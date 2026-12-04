import Papa from 'papaparse'
import type { DataValue, Dataset } from '../../engine/types'
import { loadWorkbook, worksheetDataset, safeHeaders, MAX_ROWS, MAX_COLUMNS, MAX_BYTES } from '../../engine/spreadsheet'

export function tableFromRows(name: string, raw: DataValue[][]): Dataset {
  if (!raw.length) throw new Error('The file contains no rows')
  if (raw.length > MAX_ROWS) throw new Error('Maximum 10,000 data rows per dataset')
  const width = raw.reduce((max, row) => Math.max(max, row.length), 0)
  if (width > MAX_COLUMNS) throw new Error('Maximum 200 columns per dataset')
  if (!width) throw new Error('The file has no columns')
  const columns = safeHeaders(Array.from({ length: width }, (_, index) => raw[0][index] ?? null))
  const rows = raw.slice(1).filter(row => row.some(value => value !== null && value !== '')).map(row =>
    Object.fromEntries(columns.map((column, index) => [column, row[index] ?? null])))
  return { id: crypto.randomUUID(), name, columns, rows }
}

export async function importDataset(file: File): Promise<Dataset> {
  if (file.size > MAX_BYTES) throw new Error('Maximum file size is 20 MB')
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw new Error('Choose an XLSX or CSV file')
  const workbook = await loadWorkbook({ id: '', name: file.name, columns: [], rows: [], source: file })
  const dataset = worksheetDataset(file.name, workbook.worksheets[0])
  return {
    ...dataset, source: file,
    sheets: workbook.worksheets.map(sheet => ({ name: sheet.name, rows: sheet.rowCount, columns: sheet.columnCount })),
  }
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

export function outputFilename(filename: string, format: 'xlsx' | 'csv') {
  const base = filename.replace(/\.(xlsx|csv)$/i, '').replace(/[\\/:*?"<>|]/g, '_')
  const safe = Array.from(base, char => char.charCodeAt(0) < 32 ? '_' : char).join('').trim()
  return (safe || 'results') + '.' + format
}

export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename.replace(/[\\/:*?"<>|]/g, '_')
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function datasetBlob(value: DataValue, format: 'xlsx' | 'csv'): Promise<Blob> {
  const rows = rowsForExport(value).map(row => row.map(item => item !== null && typeof item === 'object' ? JSON.stringify(item) : item))
  if (format === 'csv') return new Blob([Papa.unparse(rows, { escapeFormulae: true })], { type: 'text/csv;charset=utf-8' })
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.addWorksheet('Results').addRows(rows)
  const data = await workbook.xlsx.writeBuffer()
  return new Blob([data as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

export async function exportDataset(value: DataValue, filename: string, format: 'xlsx' | 'csv'): Promise<void> {
  downloadFile(await datasetBlob(value, format), outputFilename(filename, format))
}
