import type ExcelJS from 'exceljs'
import Papa from 'papaparse'
import type { DataValue, Dataset } from './types'

export const MAX_ROWS = 10001
export const MAX_COLUMNS = 200
export const MAX_BYTES = 20 * 1024 * 1024

export function cellValue(value: unknown): DataValue {
  if (value == null) return null
  if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') return value
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') {
    if ('result' in value) return cellValue(value.result)
    if ('richText' in value && Array.isArray(value.richText)) return value.richText.map(item => String(item.text ?? '')).join('')
    if ('text' in value) return String(value.text)
    if ('error' in value) return String(value.error)
    if ('formula' in value || 'sharedFormula' in value) return null
  }
  return String(value)
}

export function columnLetter(index: number): string {
  let result = ''
  for (let value = index; value > 0; value = Math.floor((value - 1) / 26)) {
    result = String.fromCharCode(65 + (value - 1) % 26) + result
  }
  return result
}

export function safeHeaders(row: DataValue[]): string[] {
  const used = new Set<string>()
  return row.map((value, index) => {
    const raw = String(value ?? '').trim()
    const base = !raw || ['__proto__', 'constructor', 'prototype'].includes(raw) ? 'Column ' + (index + 1) : raw
    let name = base
    let count = 2
    while (used.has(name)) name = base + ' (' + count++ + ')'
    used.add(name)
    return name
  })
}

function checkDimensions(rows: number, columns: number) {
  if (rows > MAX_ROWS || columns > MAX_COLUMNS) throw new Error('Workbook exceeds 10,000 data rows or 200 columns per sheet')
}

function integer(value: DataValue, limit: number, label: string): number {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) {
    throw new Error(label + ' must be a positive integer')
  }
  const index = Number(value)
  if (!Number.isInteger(index) || index < 1 || index > limit) throw new Error(label + ' must be between 1 and ' + limit)
  return index
}

function letterIndex(text: string): number {
  return [...text.toUpperCase()].reduce((sum, ch) => sum * 26 + ch.charCodeAt(0) - 64, 0)
}

function columnIndex(sheet: ExcelJS.Worksheet, value: DataValue): number {
  if (typeof value === 'number' || typeof value === 'string' && /^\d+$/.test(value)) {
    return integer(value, MAX_COLUMNS, 'Column')
  }
  if (typeof value !== 'string' || !value.trim()) throw new Error('Column must be a letter, number or header')
  const explicitHeader = value.startsWith('header:')
  const name = explicitHeader ? value.slice(7) : value
  const letter = /^[A-Za-z]{1,3}$/.test(name) ? letterIndex(name) : 0
  if (!explicitHeader && letter > 0 && letter <= MAX_COLUMNS) return letter
  const first = sheet.findRow(1)
  const headers = safeHeaders(Array.from({ length: sheet.columnCount }, (_, i) => cellValue(first?.findCell(i + 1)?.value)))
  const index = headers.indexOf(name)
  if (index < 0) throw new Error('Unknown column header: ' + name)
  return index + 1
}

function asCellValue(value: DataValue): ExcelJS.CellValue {
  return value !== null && typeof value === 'object' ? JSON.stringify(value) : value
}

export async function loadWorkbook(dataset: Dataset): Promise<ExcelJS.Workbook> {
  const { default: Excel } = await import('exceljs')
  const workbook = new Excel.Workbook()
  if (dataset.source && /\.xlsx$/i.test(dataset.name)) {
    await workbook.xlsx.load(await dataset.source.arrayBuffer() as Parameters<typeof workbook.xlsx.load>[0])
  } else if (dataset.source && /\.csv$/i.test(dataset.name)) {
    const parsed = Papa.parse<string[]>(await dataset.source.text(), { skipEmptyLines: false, preview: MAX_ROWS + 2 })
    const error = parsed.errors.find(item => item.code !== 'UndetectableDelimiter' || parsed.data.some(row => row.length !== 1))
    if (error) throw new Error(error.message)
    const rows = parsed.data
    if (rows.length && rows.at(-1)?.every(v => v === '')) rows.pop()
    checkDimensions(rows.length, rows.reduce((max, row) => Math.max(max, row.length), 0))
    workbook.addWorksheet('Sheet1').addRows(rows)
  } else {
    workbook.addWorksheet(dataset.sheets?.[0]?.name || 'Sheet1').addRows([
      dataset.columns, ...dataset.rows.map(row => dataset.columns.map(col => asCellValue(row[col] ?? null))),
    ])
  }
  if (!workbook.worksheets.length) throw new Error('The workbook has no worksheets')
  for (const sheet of workbook.worksheets) checkDimensions(sheet.rowCount, sheet.columnCount)
  return workbook
}

export function worksheetDataset(name: string, sheet: ExcelJS.Worksheet): Dataset {
  const first = sheet.findRow(1)
  const columns = safeHeaders(Array.from({ length: sheet.columnCount }, (_, index) => cellValue(first?.findCell(index + 1)?.value)))
  const rows: Dataset['rows'] = []
  for (let row = 2; row <= sheet.rowCount; row++) {
    const physical = sheet.findRow(row)
    if (!physical) continue
    const values = columns.map((_, index) => cellValue(physical.findCell(index + 1)?.value))
    if (values.some(value => value !== null && value !== '')) {
      rows.push(Object.fromEntries(columns.map((column, index) => [column, values[index]])))
    }
  }
  return { id: crypto.randomUUID(), name, columns, rows }
}

export class WorkbookRuntime {
  private books = new Map<string, { workbook: ExcelJS.Workbook; sheet: ExcelJS.Worksheet }>()

  async open(alias: string, dataset: Dataset) {
    const workbook = await loadWorkbook(dataset)
    this.books.set(alias, { workbook, sheet: workbook.worksheets[0] })
  }

  private book(alias: string) {
    const book = this.books.get(alias)
    if (!book) throw new Error('Workbook not open: ' + alias)
    return book
  }

  select(alias: string, name: string) {
    const book = this.book(alias)
    const sheet = book.workbook.getWorksheet(name)
    if (!sheet) throw new Error('Worksheet not found: ' + name)
    book.sheet = sheet
  }

  private sheet(alias: string, name?: string) {
    const book = this.book(alias)
    if (!name) return book.sheet
    const sheet = book.workbook.getWorksheet(name)
    if (!sheet) throw new Error('Worksheet not found: ' + name)
    return sheet
  }

  cell(alias: string, column: DataValue, row: DataValue, sheetName?: string): DataValue {
    const sheet = this.sheet(alias, sheetName)
    const r = integer(row, MAX_ROWS, 'Row')
    const c = columnIndex(sheet, column)
    return cellValue(sheet.findRow(r)?.findCell(c)?.value)
  }

  rowNumbers(alias: string, start: DataValue, end: DataValue): number[] {
    const sheet = this.sheet(alias)
    const first = integer(start, MAX_ROWS, 'Start row')
    const last = end === null ? sheet.rowCount : integer(end, MAX_ROWS, 'End row')
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i)
  }

  range(alias: string, range: DataValue): DataValue[][] {
    const match = /^([A-Za-z]{1,3})(\d+):([A-Za-z]{1,3})(\d+)$/.exec(String(range))
    if (!match) throw new Error('Enter a rectangular Excel range, e.g. A1:C4')
    const c1 = integer(letterIndex(match[1]), MAX_COLUMNS, 'Column')
    const c2 = integer(letterIndex(match[3]), MAX_COLUMNS, 'Column')
    const r1 = integer(match[2], MAX_ROWS, 'Row')
    const r2 = integer(match[4], MAX_ROWS, 'Row')
    if (c2 < c1 || r2 < r1) throw new Error('Range end must follow its start')
    const sheet = this.sheet(alias)
    return Array.from({ length: r2 - r1 + 1 }, (_, row) =>
      Array.from({ length: c2 - c1 + 1 }, (_, col) => cellValue(sheet.findRow(r1 + row)?.findCell(c1 + col)?.value)))
  }

  column(alias: string, column: DataValue, start: DataValue, end: DataValue): DataValue[] {
    const sheet = this.sheet(alias)
    const c = columnIndex(sheet, column)
    return this.rowNumbers(alias, start, end).map(row => cellValue(sheet.findRow(row)?.findCell(c)?.value))
  }

  find(alias: string, column: DataValue, value: DataValue, start: DataValue): number | null {
    const sheet = this.sheet(alias)
    const c = columnIndex(sheet, column)
    for (const row of this.rowNumbers(alias, start, null)) {
      if (cellValue(sheet.findRow(row)?.findCell(c)?.value) === value) return row
    }
    return null
  }

  write(alias: string, column: DataValue, row: DataValue, value: DataValue) {
    const sheet = this.sheet(alias)
    const r = integer(row, MAX_ROWS, 'Row')
    const c = columnIndex(sheet, column)
    sheet.getCell(r, c).value = asCellValue(value)
  }

  append(alias: string, values: DataValue): number {
    const sheet = this.sheet(alias)
    if (!Array.isArray(values) || !values.length) throw new Error('Append row requires a nonempty array')
    checkDimensions(sheet.rowCount + 1, values.length)
    return sheet.addRow(values.map(asCellValue)).number
  }

  async export(alias: string, format: 'xlsx' | 'csv'): Promise<Blob> {
    const { workbook, sheet } = this.book(alias)
    if (format === 'csv') {
      const rows = this.range(alias, 'A1:' + columnLetter(Math.max(1, sheet.columnCount)) + Math.max(1, sheet.rowCount))
      return new Blob([Papa.unparse(rows, { escapeFormulae: true })], { type: 'text/csv;charset=utf-8' })
    }
    const bytes = await workbook.xlsx.writeBuffer()
    return new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  }
}
