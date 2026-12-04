import Papa from 'papaparse'
import type { DataValue, Dataset } from '../../engine/types'

const MAX_ROWS = 10000
const MAX_COLUMNS = 200
const safeHeaders = (row: DataValue[]) => {
  const used = new Set<string>()
  return row.map((value, index) => {
    const base = String(value ?? '').trim() || 'Column ' + (index + 1)
    let name = ['__proto__', 'constructor', 'prototype'].includes(base) ? 'Column ' + (index + 1) : base
    let count = 2
    while (used.has(name)) name = base + ' (' + count++ + ')'
    used.add(name)
    return name
  })
}

export function tableFromRows(name: string, raw: DataValue[][]): Dataset {
  if (!raw.length) throw new Error('The file contains no rows')
  if (raw.length > MAX_ROWS + 1) throw new Error('Maximum 10,000 data rows per dataset')
  const width = raw.reduce((max, row) => Math.max(max, row.length), 0)
  if (width > MAX_COLUMNS) throw new Error('Maximum 200 columns per dataset')
  if (!width) throw new Error('The file has no columns')
  const columns = safeHeaders(Array.from({ length: width }, (_, index) => raw[0][index] ?? null))
  const rows = raw.slice(1).filter(row => row.some(value => value !== null && value !== '')).map(row =>
    Object.fromEntries(columns.map((column, index) => [column, row[index] ?? null])))
  return { id: crypto.randomUUID(), name, columns, rows }
}

function cellValue(value: unknown): DataValue {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') return value
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') {
    if ('result' in value) return cellValue(value.result)
    if ('richText' in value && Array.isArray(value.richText)) return value.richText.map(item => String(item.text ?? '')).join('')
    if ('text' in value) return String(value.text)
    if ('error' in value) return String(value.error)
  }
  return String(value)
}

export async function importDataset(file: File): Promise<Dataset> {
  if (file.size > 20 * 1024 * 1024) throw new Error('Maximum file size is 20 MB')
  if (/\.csv$/i.test(file.name)) {
    const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: 'greedy', preview: MAX_ROWS + 2 })
    const error = parsed.errors.find(item => item.code !== 'UndetectableDelimiter' || parsed.data.some(row => row.length !== 1))
    if (error) throw new Error(error.message)
    return tableFromRows(file.name, parsed.data)
  }
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose an XLSX or CSV file')
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await file.arrayBuffer() as Parameters<typeof workbook.xlsx.load>[0])
  const sheet = workbook.worksheets[0]
  if (!sheet) throw new Error('The workbook has no sheets')
  if (sheet.rowCount > MAX_ROWS + 1 || sheet.columnCount > MAX_COLUMNS) throw new Error('Workbook exceeds 10,000 rows or 200 columns')
  const raw: DataValue[][] = []
  for (let index = 1; index <= sheet.rowCount; index++) {
    const row = sheet.getRow(index)
    raw.push(Array.from({ length: sheet.columnCount }, (_, column) => cellValue(row.getCell(column + 1).value)))
  }
  return tableFromRows(file.name, raw)
}

function rowsForExport(value: DataValue): DataValue[][] {
  const values = Array.isArray(value) ? value : [value]
  if (values.every(row => row !== null && typeof row === 'object' && !Array.isArray(row))) {
    const records = values as Record<string, DataValue>[]
    const headers = [...new Set(records.flatMap(Object.keys))]
    return [headers, ...records.map(row => headers.map(key => row[key] ?? null))]
  }
  if (values.every(Array.isArray)) return values as DataValue[][]
  return [['Value'], ...values.map(item => [item])]
}

export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename.replace(/[\\/:*?"<>|]/g, '_')
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function exportDataset(value: DataValue, filename: string, format: 'xlsx' | 'csv'): Promise<void> {
  const rows = rowsForExport(value).map(row => row.map(item => item !== null && typeof item === 'object' ? JSON.stringify(item) : item))
  const name = filename.replace(/\.(xlsx|csv)$/i, '') + '.' + format
  if (format === 'csv') {
    const csv = Papa.unparse(rows, { escapeFormulae: true })
    downloadFile(new Blob([csv], { type: 'text/csv;charset=utf-8' }), name)
    return
  }
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Results')
  sheet.addRows(rows)
  const data = await workbook.xlsx.writeBuffer()
  downloadFile(new Blob([data as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name)
}
