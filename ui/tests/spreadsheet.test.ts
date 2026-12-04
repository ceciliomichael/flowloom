import assert from 'node:assert/strict'
import { test } from 'node:test'
import ExcelJS from 'exceljs'
import { importDataset } from '../src/features/datasets/files'
import { parseWorkflow, serializeWorkflow } from '../src/engine/parser'
import { runWorkflow, type ExecutionAdapter } from '../src/engine/interpreter'
import { WorkbookRuntime } from '../src/engine/spreadsheet'
import type { Locator } from '../src/engine/types'

test('workbook actions use physical rows, selected sheets, typed values and independent working copies', async () => {
  const original = new ExcelJS.Workbook()
  original.addWorksheet('Overview').addRow(['Unchanged'])
  const users = original.addWorksheet('Users')
  users.addRow(['UPN', 'Status', 'Count'])
  users.addRow(['john@example.com', '', 3])
  users.getCell('A4').value = 'mary@example.com'
  users.getCell('C4').value = { formula: '1+2', result: 3 }
  users.getCell('A2').font = { bold: true }
  const bytes = await original.xlsx.writeBuffer()
  const dataset = await importDataset(new File([bytes as BlobPart], 'Users.xlsx'))
  assert.deepEqual(dataset.sheets?.map(sheet => sheet.name), ['Overview', 'Users'])
  const locator: Locator = { id: 'field', name: 'Input', origin: 'https://example.com', frameUrl: 'https://example.com/', topFrame: true,
    tag: 'input', role: 'textbox', label: '', candidates: [{ kind: 'css', value: '#field' }] }
  const filled: unknown[] = []
  let output: Blob | undefined
  const adapter: ExecutionAdapter = {
    navigate: async () => {},
    interact: async (_step, _locator, value) => { filled.push(value); return null },
    confirm: async () => false,
    exportData: async () => {},
    exportWorkbook: async blob => { output = blob },
  }
  const workflow = parseWorkflow(`name: Physical worksheet
steps:
  - action: open_workbook
    dataset: Users.xlsx
    workbook: book
  - action: select_sheet
    workbook: book
    sheet: Users
  - action: read_cell
    workbook: book
    column: 1
    row: 2
    into: firstUPN
  - action: read_column
    workbook: book
    column: header:UPN
    start: 2
    end: null
    into: upns
  - action: read_range
    workbook: book
    range: A2:C4
    into: cells
  - action: find_row
    workbook: book
    column: A
    value: mary@example.com
    start: 1
    into: found
  - action: foreach_row
    workbook: book
    start: 2
    end: null
    item: rowNumber
    body:
      - action: if
        condition: cell("book", "A", rowNumber) != null
        then:
          - action: fill
            target: field
            value: '=cell("book", "A", rowNumber)'
          - action: write_cell
            workbook: book
            column: B
            row: =rowNumber
            value: Verified
        else: []
  - action: append_row
    workbook: book
    value: '=["new@example.com", "Added", 1]'
    into: appended
  - action: export_workbook
    workbook: book
    filename: Users-result.xlsx
    format: xlsx`, 'workbook-test')
  assert.deepEqual(parseWorkflow(serializeWorkflow(workflow), workflow.id), workflow)
  const result = await runWorkflow({ workflow, elements: [locator], datasets: [dataset], adapter,
    signal: new AbortController().signal, onLog: () => {}, onStep: () => {} })
  assert.equal(result.firstUPN, 'john@example.com')
  assert.deepEqual(result.upns, ['john@example.com', null, 'mary@example.com'])
  assert.equal((result.cells as unknown[][])[2][2], 3)
  assert.equal(result.found, 4)
  assert.equal(result.appended, 5)
  assert.equal(Object.hasOwn(result, 'rowNumber'), false)
  assert.deepEqual(filled, ['john@example.com', 'mary@example.com'])
  assert.ok(output)
  const exported = new ExcelJS.Workbook()
  await exported.xlsx.load(await output.arrayBuffer() as Parameters<typeof exported.xlsx.load>[0])
  assert.equal(exported.getWorksheet('Overview')?.getCell('A1').value, 'Unchanged')
  assert.equal(exported.getWorksheet('Users')?.getCell('B2').value, 'Verified')
  assert.equal(exported.getWorksheet('Users')?.getCell('B3').value, null)
  assert.equal(exported.getWorksheet('Users')?.getCell('B4').value, 'Verified')
  assert.equal(exported.getWorksheet('Users')?.getCell('A5').value, 'new@example.com')
  assert.equal(exported.getWorksheet('Users')?.getCell('A2').font.bold, true)
  const fresh = new WorkbookRuntime()
  await fresh.open('book', dataset)
  fresh.select('book', 'Users')
  assert.equal(fresh.cell('book', 'B', 2), '')
  assert.throws(() => fresh.cell('book', 0, 2), /Column/)
  assert.throws(() => fresh.cell('book', 'A', 0), /Row/)
  assert.throws(() => fresh.select('book', 'Missing'), /Worksheet not found/)
})

test('CSV physical addressing preserves blank intermediate rows and protects exported formulas', async () => {
  const dataset = await importDataset(new File(['UPN,Status\nfirst,\n,\nlast,'], 'Users.csv'))
  const book = new WorkbookRuntime()
  await book.open('csv', dataset)
  assert.deepEqual(book.column('csv', 'A', 2, null), ['first', '', 'last'])
  book.write('csv', 'B', 4, '=HYPERLINK("https://example.com")')
  const output = await book.export('csv', 'csv')
  assert.match(await output.text(), /'=HYPERLINK/)
})
