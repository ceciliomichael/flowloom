import assert from 'node:assert/strict'
import { test } from 'node:test'
import { expression, resolveValue, runCustomScript } from '../src/engine/expressions'
import { parseWorkflow, serializeWorkflow } from '../src/engine/parser'
import { runWorkflow, type ExecutionAdapter } from '../src/engine/interpreter'
import { importDataset, tableFromRows } from '../src/features/datasets/files'
import type { DataValue, Locator, Variables, Workflow } from '../src/engine/types'
import { importWorkspace, exportWorkspace } from '../src/storage/workflows'
import ExcelJS from 'exceljs'

const locator: Locator = {
  id: 'user', name: 'User ID', tag: 'input', role: 'textbox', label: 'User ID',
  origin: 'https://example.com', frameUrl: 'https://example.com/users', topFrame: true,
  candidates: [{ kind: 'css', value: '#user' }],
}

test('visual workflow round-trips through the script format, including nested blocks', () => {
  const workflow: Workflow = { id: 'workflow', name: 'Test', steps: [
    { action: 'foreach', item: 'row', source: 'rows', body: [
      { action: 'if', condition: 'row.active', then: [{ action: 'fill', target: 'user', value: '=row.id' }], else: [] },
    ] },
    { action: 'script', code: 'return lower(trim(name))', into: 'normalized' },
  ] }
  assert.deepEqual(parseWorkflow(serializeWorkflow(workflow), workflow.id), workflow)
  assert.deepEqual(importWorkspace(exportWorkspace({ workflows: [workflow], elements: [locator], activeId: workflow.id })), {
    workflows: [workflow], elements: [locator], activeId: workflow.id,
  })
  assert.throws(() => parseWorkflow('name: Test\nsteps:\n  - action: unknown', workflow.id), /Unknown action/)
  assert.throws(() => parseWorkflow('name: Test\nsteps: &s\n  - action: if\n    condition: true\n    then: *s', workflow.id))
})

test('expression evaluator supports row comparisons and rejects unsafe access', () => {
  const vars: Variables = { row: { UserPrincipalName: ' USER@example.com ' }, found: 'user@example.com', results: [] }
  assert.equal(expression('lower(trim(row.UserPrincipalName)) == found', vars), true)
  assert.equal(resolveValue('==literal', vars), '=literal')
  assert.equal(resolveValue('=row.UserPrincipalName', vars), ' USER@example.com ')
  runCustomScript('let matched = lower(trim(row.UserPrincipalName)) == found\nset results = append(results, record("Matched", matched))', vars)
  assert.deepEqual(JSON.parse(JSON.stringify(vars.results)), [{ Matched: true }])
  for (const source of ['row.constructor', 'row["__proto__"]', 'row.toString()', 'fetch("https://example.com")', 'window', 'constructor("return 1")()']) {
    assert.throws(() => expression(source, vars), undefined, source)
  }
})

test('spreadsheet rows preserve headers and values; XLSX and CSV use the same model', async () => {
  const csv = await importDataset(new File(['Name,UserPrincipalName\nJohn,john@example.com\nMary,mary@example.com'], 'Users.csv'))
  assert.deepEqual(csv.columns, ['Name', 'UserPrincipalName'])
  assert.equal(csv.rows[1].UserPrincipalName, 'mary@example.com')
  const singleColumn = await importDataset(new File(['UserPrincipalName\njohn@example.com\nmissing@example.com'], 'Single.csv'))
  assert.equal(singleColumn.rows.length, 2)
  assert.equal(singleColumn.rows[1].UserPrincipalName, 'missing@example.com')
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Users')
  sheet.addRows([['Name', 'UserPrincipalName'], ['John', 'john@example.com'], ['Mary', 'mary@example.com']])
  const buffer = await workbook.xlsx.writeBuffer()
  const xlsx = await importDataset(new File([buffer as BlobPart], 'Users.xlsx'))
  assert.deepEqual(xlsx.rows, csv.rows)
  const duplicate = tableFromRows('duplicate.csv', [['A', 'A', '__proto__'], [1, 2, 3]])
  assert.deepEqual(duplicate.columns, ['A', 'A (2)', 'Column 3'])
})

test('engine processes each dataset row and records match results in both branches', async () => {
  const dataset = tableFromRows('Users.xlsx', [
    ['UserPrincipalName'], ['john@example.com'], ['missing@example.com'],
  ])
  let input = ''
  let exported: DataValue = null
  const adapter: ExecutionAdapter = {
    navigate: async () => {},
    interact: async (step, _locator, value) => {
      if (step.action === 'fill') input = String(value)
      if (step.action === 'read') return input === 'john@example.com' ? input : 'not found'
      return null
    },
    confirm: async () => true,
    exportData: async value => { exported = value },
  }
  const workflow = parseWorkflow(`name: Users
steps:
  - action: import
    dataset: Users.xlsx
    into: rows
  - action: set
    into: results
    value: =[]
  - action: foreach
    item: row
    source: rows
    body:
      - action: fill
        target: user
        value: =row.UserPrincipalName
      - action: read
        target: user
        mode: value
        into: found
      - action: if
        condition: lower(found) == lower(row.UserPrincipalName)
        then:
          - action: set
            into: status
            value: Matched
        else:
          - action: set
            into: status
            value: Not matched
      - action: script
        code: set results = append(results, record("UserPrincipalName", row.UserPrincipalName, "Status", status))
  - action: export
    value: =results
    filename: Results.xlsx
    format: xlsx`, 'workflow')
  const result = await runWorkflow({ workflow, elements: [locator], datasets: [dataset], adapter,
    signal: new AbortController().signal, onLog: () => {}, onStep: () => {} })
  assert.deepEqual(JSON.parse(JSON.stringify(exported)), [
    { UserPrincipalName: 'john@example.com', Status: 'Matched' },
    { UserPrincipalName: 'missing@example.com', Status: 'Not matched' },
  ])
  assert.equal(Object.hasOwn(result, 'row'), false)
})

test('stop and declined confirmations prevent subsequent browser writes', async () => {
  let writes = 0
  const adapter: ExecutionAdapter = {
    navigate: async () => {},
    interact: async () => { writes++; return null },
    confirm: async () => false,
    exportData: async () => {},
  }
  const workflow: Workflow = { id: 'test', name: 'Confirm', steps: [
    { action: 'confirm', message: 'Continue?' }, { action: 'click', target: locator.id },
  ] }
  const controller = new AbortController()
  const options = { workflow, elements: [locator], datasets: [], adapter, signal: controller.signal, onLog: () => {}, onStep: () => {} }
  await assert.rejects(runWorkflow(options), /declined confirmation/)
  controller.abort(new Error('Stopped'))
  await assert.rejects(runWorkflow(options), /Stopped/)
  assert.equal(writes, 0)
})
