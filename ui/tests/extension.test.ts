import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'
import ExcelJS from 'exceljs'
import type { Locator, Workflow } from '../src/engine/types'

test('packaged extension captures, edits, executes and persists workbooks', { timeout: 90000 }, async () => {
  const server = createServer((request, response) => {
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.end(request.url === '/frame' ? '<button id="inFrame">Frame action</button>' : `<!doctype html>
      <form id="searchForm"><label for="user">User ID</label><input id="user" />
      <button id="search" type="submit">Search</button></form><output id="result" style="display:inline-block;min-width:100px;min-height:20px"></output>
      <label for="active">Active</label><input id="active" type="checkbox"/>
      <select id="group"><option>One</option><option>Two</option></select>
      <table id="records"><tr><th>User ID</th></tr><tr><td>john@example.com</td></tr></table>
      <iframe src="/frame"></iframe>
      <script>
        searchForm.addEventListener('submit', event => {
          event.preventDefault();
          result.textContent = ['john@example.com', 'dogs'].includes(user.value) ? user.value : 'Not found';
        });
        user.addEventListener('keydown', event => {
          if (event.key === 'Enter') user.dataset.trustedEnter = String(event.isTrusted);
        });
      </script>`)
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  const temp = await mkdtemp(join(tmpdir(), 'auto-ui-test-'))
  const extension = join(temp, 'extension')
  let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined
  try {
    await cp(resolve('dist'), extension, { recursive: true })
    // Grant only the local fixture host in a disposable test copy. The production
    // manifest still requests host permissions through Chrome at runtime.
    const manifestPath = join(extension, 'manifest.json')
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
    assert.ok(!manifest.permissions.includes('debugger'))
    manifest.host_permissions = ['http://127.0.0.1/*']
    await writeFile(manifestPath, JSON.stringify(manifest))
    context = await chromium.launchPersistentContext(join(temp, 'profile'), {
      headless: true, channel: 'chromium', executablePath: process.env.AUTO_UI_CHROMIUM || undefined,
      downloadsPath: join(temp, 'downloads'),
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
      viewport: { width: 420, height: 850 },
    })
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15000 })
    const extensionId = new URL(worker.url()).hostname
    const target = await context.newPage()
    await target.goto(url)
    const panel = await context.newPage()
    const errors: string[] = []
    panel.on('pageerror', error => errors.push(error.message))
    await panel.goto('chrome-extension://' + extensionId + '/index.html')
    await panel.getByRole('heading', { name: 'Workflows', exact: true }).waitFor()
    // A dropdown inside a label previously received a second activation after selection.
    await panel.getByRole('button', { name: 'New action', exact: true }).click()
    await panel.getByRole('option', { name: 'Extraction · Read element', exact: true }).click()
    await panel.getByRole('button', { name: 'Add', exact: true }).click()
    const readMode = panel.getByRole('button', { name: 'Read operation', exact: true })
    await readMode.click()
    await panel.getByRole('option', { name: 'Get field value', exact: true }).click()
    assert.equal(await readMode.getAttribute('aria-expanded'), 'false')
    assert.match(await readMode.innerText(), /Get field value/)
    await panel.getByRole('button', { name: 'Delete step', exact: true }).click()
    // Verify the actual Softsurface dropdown opens and selects an action.
    await panel.getByRole('button', { name: 'New action', exact: true }).click()
    await panel.getByRole('option', { name: 'Logic · Set variable', exact: true }).click()
    await panel.getByRole('button', { name: 'Add', exact: true }).click()
    await panel.getByText('Variable name', { exact: true }).waitFor()
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    assert.match(await panel.getByRole('textbox', { name: 'Workflow script' }).inputValue(), /action: set/)
    await panel.getByRole('textbox', { name: 'Workflow script' }).fill('name: Browser test\nsteps:\n  - action: set\n    into: result\n    value: 42\n  - action: assert\n    condition: result == 42')
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
    await panel.getByText('Assert condition', { exact: true }).waitFor()
    await panel.getByRole('button', { name: 'Run workflow', exact: true }).click()
    await panel.getByText('Workflow completed', { exact: true }).waitFor()
    // Use the extension's content script and messages against the real local page.
    const tabId = await worker.evaluate(async (address) => {
      const tabs = await chrome.tabs.query({})
      const tab = tabs.find(item => item.url?.startsWith(address))
      if (tab?.id === undefined) throw new Error('Test tab not found')
      await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['content.js'] })
      return tab.id
    }, url)
    async function pick(selector: string) {
      const token = Math.random().toString()
      await panel.evaluate(({ tabId, token }) => {
        const state = globalThis as typeof globalThis & { testPick?: unknown }
        state.testPick = undefined
        chrome.runtime.onMessage.addListener((message: { kind: string; token: string; locator: unknown }) => {
          if (message.kind !== 'AUTO_UI_PICKED' || message.token !== token) return
          state.testPick = message.locator
        })
        return chrome.tabs.sendMessage(tabId, { kind: 'AUTO_UI_PICK_START', token }, { frameId: 0 })
      }, { tabId, token })
      await target.locator(selector).hover()
      await target.locator(selector).click()
      await panel.waitForFunction(() => Boolean((globalThis as typeof globalThis & { testPick?: unknown }).testPick))
      return await panel.evaluate(() => (globalThis as typeof globalThis & { testPick?: unknown }).testPick) as Locator
    }
    const user = await pick('#user')
    const search = await pick('#search')
    assert.equal(await target.locator('#result').textContent(), '', 'Picking must not click the page button')
    const result = await pick('#result')
    const checkbox = await pick('#active')
    assert.equal(await target.locator('#active').isChecked(), false)
    async function action(step: object, locator: unknown, value: unknown = null) {
      return panel.evaluate(({ tabId, step, locator, value }) => chrome.tabs.sendMessage(tabId,
        { kind: 'AUTO_UI_INTERACT', step, locator, value }, { frameId: 0 }), { tabId, step, locator, value })
    }
    assert.deepEqual(await action({ action: 'fill' }, user, 'john@example.com'), { ok: true, value: null })
    assert.deepEqual(await action({ action: 'read', mode: 'value' }, user), { ok: true, value: 'john@example.com' })
    assert.deepEqual(await action({ action: 'click' }, search), { ok: true, value: null })
    assert.deepEqual(await action({ action: 'read', mode: 'text' }, result), { ok: true, value: 'john@example.com' })
    assert.deepEqual(await action({ action: 'check' }, checkbox, true), { ok: true, value: null })
    assert.equal(await target.locator('#active').isChecked(), true)
    // Configure a captured fill action in the actual capture modal, then execute it.
    await panel.getByRole('button', { name: 'Workflows', exact: true }).click()
    await target.bringToFront()
    await panel.getByText('127.0.0.1', { exact: true }).waitFor({ timeout: 10000 })
    await panel.getByRole('button', { name: 'Pick element', exact: true }).click()
    await target.waitForFunction(() => Boolean(document.querySelector('html > div[style*="2147483647"]')))
    await target.locator('#user').hover()
    await target.locator('#user').click()
    const capture = panel.getByRole('dialog', { name: 'Element captured' })
    await capture.waitFor()
    assert.match(await capture.getByRole('button', { name: 'Interaction', exact: true }).innerText(), /Fill field/)
    await capture.getByRole('textbox', { name: 'Script reference ID' }).fill('configured_user')
    assert.equal(await capture.getByRole('button', { name: 'Captured element', exact: true }).count(), 0)
    const valueType = capture.getByRole('button', { name: 'Value type', exact: true })
    await valueType.click()
    await capture.getByRole('option', { name: 'Expression / variable', exact: true }).click()
    assert.equal(await valueType.getAttribute('aria-expanded'), 'false')
    await capture.getByRole('textbox', { name: 'Value', exact: true }).fill('"configured@example.com"')
    await capture.getByRole('button', { name: 'Save element & action', exact: true }).click()
    await capture.waitFor({ state: 'hidden' })
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    const configuredSource = await panel.getByRole('textbox', { name: 'Workflow script' }).inputValue()
    assert.match(configuredSource, /target: configured_user/)
    assert.match(configuredSource, /configured@example\.com/)
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
    await target.bringToFront()
    await panel.getByRole('button', { name: 'Run workflow', exact: true }).click()
    await panel.getByText('Workflow completed', { exact: true }).waitFor({ timeout: 15000 })
    assert.equal(await target.locator('#user').inputValue(), 'configured@example.com')
    // Emulate Enter's implicit form submission without debugger permission.
    await panel.getByRole('button', { name: 'Workflows', exact: true }).click()
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    await panel.getByRole('textbox', { name: 'Workflow script' }).fill(`name: Keyboard search
steps:
  - action: fill
    target: configured_user
    value: initial
  - action: press
    target: configured_user
    value: Ctrl+A
  - action: press
    target: configured_user
    value: Backspace
  - action: read
    target: configured_user
    mode: value
    into: cleared
  - action: assert
    condition: cleared == ""
  - action: fill
    target: configured_user
    value: dogs
  - action: press
    target: configured_user
    value: Enter
  - action: press
    target: configured_user
    value: Tab
`)
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
    await target.bringToFront()
    await panel.getByRole('button', { name: 'Run workflow', exact: true }).click()
    await panel.getByText('Workflow completed', { exact: true }).waitFor({ timeout: 15000 })
    assert.equal(await target.locator('#result').textContent(), 'dogs')
    assert.equal(await target.locator('#user').getAttribute('data-trusted-enter'), 'false')
    assert.equal(await target.evaluate(() => document.activeElement?.id), 'search')
    assert.deepEqual(await action({ action: 'press' }, search, 'Shift+Tab'), { ok: true, value: null })
    assert.equal(await target.evaluate(() => document.activeElement?.id), 'user')
    assert.deepEqual(await action({ action: 'press' }, user, 'Home'), { ok: true, value: null })
    assert.deepEqual(await action({ action: 'press' }, user, 'Delete'), { ok: true, value: null })
    assert.equal(await target.locator('#user').inputValue(), 'ogs')
    assert.deepEqual(await action({ action: 'press' }, user, 'd'), { ok: true, value: null })
    assert.equal(await target.locator('#user').inputValue(), 'dogs')
    await target.locator('#user').evaluate(element => {
      element.addEventListener('keydown', event => {
        if ((event as KeyboardEvent).key === 'Enter') event.preventDefault()
      }, { once: true })
    })
    await target.locator('#result').evaluate(element => { element.textContent = 'unchanged' })
    assert.deepEqual(await action({ action: 'press' }, user, 'Enter'), { ok: true, value: null })
    assert.equal(await target.locator('#result').textContent(), 'unchanged', 'Cancelled Enter must not submit')
    // Load CSV through the packaged UI and run a real data workflow.
    await panel.getByRole('button', { name: 'Data', exact: true }).click()
    await panel.locator('input[type=file][accept=".xlsx,.csv"]').setInputFiles({
      name: 'Users.csv', mimeType: 'text/csv', buffer: Buffer.from('UserPrincipalName\njohn@example.com\nmissing@example.com'),
    })
    await panel.getByText('2 rows · 1 columns', { exact: true }).waitFor()
    await panel.getByRole('button', { name: 'Use in workflow', exact: true }).click()
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    assert.match(await panel.getByRole('textbox', { name: 'Workflow script' }).inputValue(), /dataset: Users.csv/)
    const workbook = new ExcelJS.Workbook()
    workbook.addWorksheet('Users').addRows([['Name', 'UserPrincipalName'], ['John', 'john@example.com'], ['Missing', 'missing@example.com']])
    const bytes = await workbook.xlsx.writeBuffer()
    await panel.getByRole('button', { name: 'Data', exact: true }).click()
    await panel.locator('input[type=file][accept=".xlsx,.csv"]').setInputFiles({
      name: 'Users.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from(bytes),
    })
    await panel.getByText('2 rows · 2 columns', { exact: true }).waitFor({ timeout: 10000 })
    const combined: Workflow = { id: 'excel-browser', name: 'Excel browser comparison', steps: [
      { action: 'import', dataset: 'Users.xlsx', into: 'rows' },
      { action: 'set', into: 'results', value: '=[]' },
      { action: 'foreach', item: 'row', source: 'rows', body: [
        { action: 'fill', target: 'user', value: '=row.UserPrincipalName' },
        { action: 'click', target: 'search' },
        { action: 'read', target: 'result', mode: 'text', into: 'found' },
        { action: 'script', code: 'set results = append(results, record("UserPrincipalName", row.UserPrincipalName, "Matched", found == row.UserPrincipalName))' },
      ] },
      { action: 'assert', condition: 'len(results) == 2 && results[0].Matched && !results[1].Matched' },
      { action: 'export', value: '=results', filename: 'Results.xlsx', format: 'xlsx' },
    ] }
    const backup = { workflows: [combined], elements: [{ ...user, id: 'user' }, { ...search, id: 'search' }, { ...result, id: 'result' }], activeId: combined.id }
    await panel.getByRole('button', { name: 'Workflows', exact: true }).click()
    await panel.locator('input[type=file][accept=".json"]').setInputFiles({
      name: 'workflow.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
    })
    await panel.getByRole('button', { name: 'Replace', exact: true }).click()
    await panel.getByRole('button', { name: 'Active workflow' }).filter({ hasText: 'Excel browser comparison' }).waitFor()
    await target.bringToFront()
    await panel.getByText('127.0.0.1', { exact: true }).waitFor({ timeout: 10000 })
    await panel.getByRole('button', { name: 'Run workflow', exact: true }).click()
    await panel.getByText('Workflow completed', { exact: true }).waitFor({ timeout: 15000 })
    // Background downloads belong to Chrome, not the extension panel.
    const downloads = await worker.evaluate(() => chrome.downloads.search({ state: 'complete' }))
    // Playwright names downloads with GUIDs in the temporary download directory.
    const download = downloads.find(item => item.byExtensionId === extensionId && item.mime.includes('spreadsheetml'))
    assert.ok(download, JSON.stringify(downloads))
    const exported = new ExcelJS.Workbook()
    await exported.xlsx.readFile(download.filename)
    assert.deepEqual(exported.worksheets[0].getSheetValues().slice(1).map(row => (row as unknown[]).slice(1)), [
      ['UserPrincipalName', 'Matched'], ['john@example.com', true], ['missing@example.com', false],
    ])
    // A new panel sees persisted datasets and previous runs.
    await panel.reload()
    await panel.getByRole('button', { name: 'Data', exact: true }).click()
    await panel.getByRole('strong').filter({ hasText: /^Users\.xlsx$/ }).waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await context?.close()
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(temp, { force: true, recursive: true, maxRetries: 5, retryDelay: 250 })
  }
})
