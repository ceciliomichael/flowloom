import assert from 'node:assert/strict'
import { test } from 'node:test'
import { expression, resolveValue, runCustomScript } from '../src/engine/expressions'
import { parseWorkflow, serializeWorkflow, validateSteps } from '../src/engine/parser'
import { buildSequence, replaceList } from '../src/features/builder/sequence'
import { runWorkflow, type ExecutionAdapter } from '../src/engine/interpreter'
import { importDataset, tableFromRows } from '../src/features/datasets/files'
import type { DataValue, Locator, Variables, Workflow } from '../src/engine/types'
import { importWorkspace, exportWorkspace } from '../src/storage/workflows'
import { planSites } from '../src/extension/browser'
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

test('current URL is a target-free action that can be read again inside either branch', async () => {
  let currentUrl = 'https://example.com/start'
  const adapter: ExecutionAdapter = {
    navigate: async url => { currentUrl = url },
    getCurrentUrl: async () => currentUrl,
    interact: async () => { throw new Error('No element interactions expected') },
    confirm: async () => true,
    exportData: async () => {},
  }
  const workflow = parseWorkflow(`name: URL branch
steps:
  - action: get_url
    into: currentUrl
  - action: if
    condition: startsWith(currentUrl, "https://example.com/users")
    then:
      - action: get_url
        into: matchedUrl
    else:
      - action: navigate
        url: https://example.com/users?view=list#results
      - action: get_url
        into: matchedUrl
  - action: assert
    condition: startsWith(matchedUrl, "https://example.com/users")
`, 'url-test')
  assert.deepEqual(parseWorkflow(serializeWorkflow(workflow), workflow.id), workflow)
  const options = { workflow, elements: [], datasets: [], adapter,
    signal: new AbortController().signal, onLog: () => {}, onStep: () => {} }
  assert.equal(planSites([{ action: 'get_url', into: 'currentUrl' }], []).browser, true)
  assert.equal(planSites([{ action: 'if', condition: 'true', then: [], else: [{ action: 'get_url', into: 'currentUrl' }] }], []).browser, true)
  const first = await runWorkflow(options)
  assert.equal(first.currentUrl, 'https://example.com/start')
  assert.equal(first.matchedUrl, 'https://example.com/users?view=list#results')
  const second = await runWorkflow(options)
  assert.equal(second.currentUrl, second.matchedUrl)
  await assert.rejects(runWorkflow({ ...options, adapter: { ...adapter, getCurrentUrl: undefined } }), /unavailable without a browser tab/)
  assert.throws(() => parseWorkflow('name: Invalid\nsteps:\n  - action: get_url\n    into: bad-name', 'invalid'), /Invalid variable name/)
})

test('structured conditions use live browser state and empty branches continue', async () => {
  let current = 'https://other.example/start'
  let navigations = 0
  const adapter: ExecutionAdapter = {
    navigate: async url => { current = url; navigations++ },
    getCurrentUrl: async () => current,
    interact: async () => false,
    confirm: async () => true,
    exportData: async () => {},
  }
  const workflow = parseWorkflow(`name: No-code domain check
steps:
  - action: if
    condition:
      source: domain
      operator: equals
      right: example.com
    then: []
    else:
      - action: navigate
        url: https://example.com/users
  - action: compare
    condition:
      source: url
      operator: ends_with
      right: /users
    into: matched
  - action: assert
    condition:
      source: value
      left: =matched
      operator: equals
      right: true
  - action: if
    condition:
      source: element
      target: user
      operator: missing
    then:
      - action: set
        into: missing
        value: true
    else: []
  - action: wait_url
    condition:
      source: domain
      operator: equals
      right: example.com
    timeout: 500
`, 'conditions')
  assert.deepEqual(parseWorkflow(serializeWorkflow(workflow), workflow.id), workflow)
  assert.deepEqual(planSites(workflow.steps, [locator]).sites, ['https://example.com/users', 'https://example.com'])
  const options = { workflow, elements: [locator], datasets: [], adapter,
    signal: new AbortController().signal, onLog: () => {}, onStep: () => {} }
  const first = await runWorkflow(options)
  assert.equal(first.matched, true)
  assert.equal(first.missing, true)
  assert.equal(navigations, 1)
  await runWorkflow(options)
  assert.equal(navigations, 1)
  const wait = parseWorkflow('name: Timeout\nsteps:\n  - action: wait_url\n    condition: {source: domain, operator: equals, right: never.example}\n    timeout: 1', 'wait')
  await assert.rejects(runWorkflow({ ...options, workflow: wait }), /Timed out waiting for URL/)
  assert.throws(() => parseWorkflow('name: Bad\nsteps:\n  - action: if\n    condition: {source: domain, operator: unknown, right: example.com}', 'bad'), /Invalid condition operator/)
})

test('bounded loops, list appends and nested flow controls preserve outer scope', async () => {
  const adapter: ExecutionAdapter = {
    navigate: async () => {},
    interact: async () => { throw new Error('unexpected browser action') },
    confirm: async () => true,
    exportData: async () => {},
  }
  const workflow = parseWorkflow(`name: No-code loops
steps:
  - action: set
    into: results
    value: =[]
  - action: repeat
    times: 5
    item: iteration
    body:
      - action: if
        condition: {source: value, left: =iteration, operator: equals, right: 2}
        then:
          - action: continue
        else: []
      - action: if
        condition: {source: value, left: =iteration, operator: equals, right: 4}
        then:
          - action: break
        else: []
      - action: append_variable
        into: results
        value: =iteration
  - action: set
    into: counter
    value: 0
  - action: while
    condition: {source: value, left: =counter, operator: less, right: 2}
    limit: 3
    body:
      - action: set
        into: counter
        value: =counter + 1
  - action: delay
    milliseconds: 0
  - action: stop
  - action: set
    into: counter
    value: 99
`, 'loops')
  assert.deepEqual(parseWorkflow(serializeWorkflow(workflow), workflow.id), workflow)
  const options = { workflow, elements: [], datasets: [], adapter,
    signal: new AbortController().signal, onLog: () => {}, onStep: () => {} }
  const result = await runWorkflow(options)
  assert.deepEqual(result.results, [1, 3])
  assert.equal(result.counter, 2)
  assert.equal(Object.hasOwn(result, 'iteration'), false)
  assert.throws(() => parseWorkflow('name: Invalid\nsteps:\n  - action: break', 'bad'), /inside a loop/)
  const infinite = parseWorkflow('name: Limit\nsteps:\n  - action: while\n    condition: "true"\n    limit: 2\n    body: []', 'limit')
  await assert.rejects(runWorkflow({ ...options, workflow: infinite }), /iteration limit/)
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

test('sequential cards preserve structured branches and loops', () => {
  const workflow: Workflow = { id: 'sequence', name: 'Sequence', steps: [
    { action: 'if', condition: 'true', then: [{ action: 'log', value: 'yes' }], else: [
      { action: 'if', condition: 'false', then: [], else: [{ action: 'log', value: 'no' }] },
    ] },
    { action: 'repeat', times: 2, item: 'iteration', body: [] },
  ] }
  const { rows } = buildSequence(workflow.steps, [], [])
  assert.deepEqual(rows.map(row => row.kind === 'action' ? row.elseIf ? 'else_if' : row.step.action : row.kind),
    ['if', 'log', 'else_if', 'else', 'log', 'end_if', 'repeat', 'end_loop'])
  const otherwise = rows.find(row => row.kind === 'else')!
  const next = replaceList(workflow.steps, otherwise.insert.list.location, [{ action: 'log', value: 'replacement' }])
  assert.deepEqual(validateSteps(next), next)
  const first = next[0]
  assert.ok(first.action === 'if' && first.else[0].action === 'if')
  assert.deepEqual(first.else[0].else, [{ action: 'log', value: 'replacement' }])
  assert.deepEqual(parseWorkflow(serializeWorkflow(workflow), workflow.id), workflow)
})

test('labels and jumps stay in their own action list and respect execution limits', async () => {
  const adapter: ExecutionAdapter = {
    navigate: async () => {},
    interact: async () => { throw new Error('unexpected interaction') },
    confirm: async () => true,
    exportData: async () => {},
  }
  const workflow: Workflow = { id: 'jump', name: 'Jump', steps: [
    { action: 'set', into: 'counter', value: 0 },
    { action: 'goto', label: 'start' },
    { action: 'set', into: 'counter', value: 99 },
    { action: 'label', name: 'start' },
    { action: 'comment', text: 'This is a note, not an instruction' },
    { action: 'set', into: 'counter', value: '=counter + 1' },
    { action: 'assert', condition: 'counter == 1' },
  ] }
  const options = { workflow, elements: [], datasets: [], adapter, signal: new AbortController().signal, onLog: () => {}, onStep: () => {} }
  assert.equal((await runWorkflow(options)).counter, 1)
  assert.deepEqual(parseWorkflow(serializeWorkflow(workflow), workflow.id), workflow)
  assert.throws(() => validateSteps([{ action: 'goto', label: 'inside' }, { action: 'if', condition: 'true', then: [{ action: 'label', name: 'inside' }], else: [] }]), /same action list/)
  assert.throws(() => validateSteps([{ action: 'label', name: 'same' }, { action: 'label', name: 'same' }]), /Duplicate label/)
  const infinite: Workflow = { id: 'limit', name: 'Limit', steps: [{ action: 'label', name: 'again' }, { action: 'goto', label: 'again' }] }
  await assert.rejects(runWorkflow({ ...options, workflow: infinite }), /20,000/)
})
