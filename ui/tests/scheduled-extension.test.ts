import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'
import ExcelJS from 'exceljs'
import type { Locator, Workflow } from '../src/engine/types'

test('scheduled workbook runs in its own tab and exports while panel is closed', { timeout: 150000 }, async () => {
  const server = createServer((_req, response) => {
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.end(`<!doctype html><form id="searchForm"><label for="user">User ID</label><input id="user" />
      <button type="submit">Search</button></form><output id="result" style="display:inline-block;min-height:20px"></output>
      <script>searchForm.addEventListener('submit', event => {
        event.preventDefault();
        result.textContent = user.value === 'john@example.com' ? user.value : 'Not found';
      })</script>`)
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  const temp = await mkdtemp(join(tmpdir(), 'auto-ui-schedule-test-'))
  const extension = join(temp, 'extension')
  let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined
  try {
    await cp(resolve('dist'), extension, { recursive: true })
    const manifestPath = join(extension, 'manifest.json')
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
    assert.ok(!manifest.permissions.includes('debugger'))
    manifest.host_permissions = ['http://127.0.0.1/*']
    await writeFile(manifestPath, JSON.stringify(manifest))
    context = await chromium.launchPersistentContext(join(temp, 'profile'), {
      headless: true, channel: 'chromium', executablePath: process.env.AUTO_UI_CHROMIUM || undefined,
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
      downloadsPath: join(temp, 'downloads'), viewport: { width: 420, height: 850 },
    })
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15000 })
    const extensionId = new URL(worker.url()).hostname
    const target = await context.newPage()
    await target.goto(url)
    await target.locator('#user').fill('user-is-browsing')
    const panel = await context.newPage()
    const errors: string[] = []
    panel.on('pageerror', error => errors.push(error.message))
    await panel.goto('chrome-extension://' + extensionId + '/index.html')
    await panel.getByRole('heading', { name: 'Workflows', exact: true }).waitFor()
    // Import the initial file, then replace it by the same name with new values.
    async function upload(rows: string[][]) {
      const workbook = new ExcelJS.Workbook()
      workbook.addWorksheet('Overview').addRow(['Keep me'])
      workbook.addWorksheet('Users').addRows(rows)
      const bytes = await workbook.xlsx.writeBuffer()
      await panel.locator('input[type=file][accept=".xlsx,.csv"]').setInputFiles({
        name: 'Users.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(bytes),
      })
    }
    await panel.getByRole('button', { name: 'Data', exact: true }).click()
    await upload([['Name', 'UPN'], ['Old', 'old@example.com']])
    await panel.getByRole('strong').filter({ hasText: /^Users\.xlsx$/ }).waitFor()
    const originalId = await panel.evaluate(async () => {
      const request = indexedDB.open('auto-ui-data', 1)
      const db: IDBDatabase = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
      const get = db.transaction('datasets').objectStore('datasets').getAll()
      const rows = await new Promise<any[]>((resolve, reject) => { get.onsuccess = () => resolve(get.result); get.onerror = () => reject(get.error) })
      db.close()
      return rows[0].id
    })
    await upload([['Name', 'UPN'], ['John', 'john@example.com'], ['Missing', 'missing@example.com']])
    await panel.getByRole('button', { name: 'Import file', exact: true }).waitFor()
    await panel.getByRole('button', { name: 'Preview worksheet' }).click()
    await panel.getByRole('option', { name: 'Users', exact: true }).click()
    await panel.getByText('john@example.com', { exact: true }).waitFor()
    const newId = await panel.evaluate(async () => {
      const req = indexedDB.open('auto-ui-data', 1)
      const db: IDBDatabase = await new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error) })
      const get = db.transaction('datasets').objectStore('datasets').getAll()
      const rows = await new Promise<any[]>((resolve, reject) => { get.onsuccess = () => resolve(get.result); get.onerror = () => reject(get.error) })
      db.close()
      if (rows.length !== 1) throw new Error('Same-name upload duplicated workbook')
      return rows[0].id
    })
    assert.equal(newId, originalId)
    const workflow: Workflow = { id: 'scheduled-workbook', name: 'Scheduled workbook search', steps: [
      { action: 'get_url', into: 'currentUrl' },
      { action: 'assert', condition: 'currentUrl == "' + url + '/"' },
      { action: 'if', condition: { source: 'domain', operator: 'equals', right: '127.0.0.1' }, then: [], else: [{ action: 'assert', condition: 'false' }] },
      { action: 'open_workbook', dataset: 'Users.xlsx', workbook: 'book' },
      { action: 'select_sheet', workbook: 'book', sheet: 'Users' },
      { action: 'foreach_row', workbook: 'book', start: 2, end: null, item: 'rowNumber', body: [
        { action: 'fill', target: 'user', value: '=cell("book", "B", rowNumber)' },
        { action: 'press', target: 'user', value: 'Enter' },
        { action: 'read', target: 'result', mode: 'text', into: 'found' },
        { action: 'write_cell', workbook: 'book', column: 'C', row: '=rowNumber', value: '=found' },
      ] },
      { action: 'assert', condition: 'cell("book", "C", 2) == "john@example.com" && cell("book", "C", 3) == "Not found"' },
      { action: 'export_workbook', workbook: 'book', filename: 'Scheduled-result.xlsx', format: 'xlsx' },
    ] }
    const elements: Locator[] = [
      { id: 'user', name: 'User ID', origin: url, frameUrl: url + '/', topFrame: true, tag: 'input', role: 'textbox', label: 'User ID', candidates: [{ kind: 'css', value: '#user' }] },
      { id: 'result', name: 'Result', origin: url, frameUrl: url + '/', topFrame: true, tag: 'output', role: '', label: '', candidates: [{ kind: 'css', value: '#result' }] },
    ]
    await panel.getByRole('button', { name: 'Workflows', exact: true }).click()
    await panel.locator('input[type=file][accept=".json"]').setInputFiles({
      name: 'scheduled.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ workflows: [workflow], elements, activeId: workflow.id })),
    })
    await panel.getByRole('button', { name: 'Replace', exact: true }).click()
    await panel.getByRole('button', { name: 'Active workflow' }).filter({ hasText: workflow.name }).waitFor()
    await panel.getByRole('button', { name: /For each row/ }).click()
    await panel.getByRole('button', { name: /Fill field/ }).click()
    assert.match(await panel.getByRole('button', { name: 'Value type', exact: true }).innerText(), /Excel cell/)
    assert.equal(await panel.getByRole('textbox', { name: 'Opened workbook alias' }).inputValue(), 'book')
    assert.equal(await panel.getByRole('textbox', { name: 'Row number or loop variable' }).inputValue(), 'rowNumber')
    await panel.getByRole('button', { name: 'Save', exact: true }).click()
    await panel.getByText(/top-level actions · Saved/).waitFor()
    // An unsaved change must never be committed implicitly by a schedule.
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    const script = panel.getByRole('textbox', { name: 'Workflow script' })
    await script.fill('name: Unsaved replacement\nsteps:\n  - action: assert\n    condition: "false"')
    await panel.getByText(/top-level actions · Unsaved/).waitFor()
    await panel.getByRole('button', { name: 'Schedules', exact: true }).click()
    await panel.getByText('Unsaved workflow changes are excluded. Press Ctrl + S to update the saved workflows.', { exact: true }).waitFor()
    await panel.getByRole('button', { name: 'New schedule' }).click()
    const dialog = panel.getByRole('dialog', { name: 'Schedule workflow' })
    const picker = dialog.getByRole('button', { name: /^First scheduled time \(local\):/ })
    await picker.click()
    await dialog.getByRole('grid').waitFor()
    await dialog.getByRole('button', { name: 'Next month', exact: true }).click()
    const selectedDay = dialog.getByRole('grid').getByRole('button', { name: /, .* 15, \d{4}$/ }).first()
    const expectedDate = await selectedDay.getAttribute('aria-label')
    assert.ok(expectedDate)
    await selectedDay.click()
    await dialog.getByRole('button', { name: 'Time hours', exact: true }).click()
    await panel.getByRole('option', { name: '10', exact: true }).click()
    await dialog.getByRole('button', { name: 'Time minutes', exact: true }).click()
    await panel.getByRole('option', { name: '35', exact: true }).click()
    await dialog.getByRole('button', { name: 'Time period', exact: true }).click()
    await panel.getByRole('option', { name: 'PM', exact: true }).click()
    await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
    assert.match(await picker.getAttribute('aria-label') ?? '', /10:35\s*PM/i)
    await dialog.getByRole('textbox', { name: 'Starting website (required for browser actions)' }).fill(url)
    await dialog.getByRole('button', { name: 'Save schedule' }).click()
    await dialog.waitFor({ state: 'hidden' })
    await panel.getByText('Enabled', { exact: true }).waitFor()
    const saved = await panel.evaluate(async () => (await chrome.runtime.sendMessage({ kind: 'AUTO_UI_RUNTIME_SCHEDULES' })).value[0])
    const expectedStart = new Date(expectedDate)
    expectedStart.setHours(22, 35, 0, 0)
    assert.equal(saved.startAt, expectedStart.getTime(), 'Softsurface picker must save the selected local date and time')
    const scheduledId = await panel.evaluate(async () => {
      const schedules = await chrome.runtime.sendMessage({ kind: 'AUTO_UI_RUNTIME_SCHEDULES' })
      const previous = schedules.value[0]
      const response = await chrome.runtime.sendMessage({ kind: 'AUTO_UI_RUNTIME_SCHEDULE_SAVE', schedule: {
        ...previous, frequency: 'once', startAt: Date.now() + 6000, closeTab: true, enabled: true,
      } })
      if (!response.ok) throw new Error(response.error)
      return response.value.id as string
    })
    const alarm = await worker.evaluate(id => chrome.alarms.get('auto-ui-schedule:' + id), scheduledId)
    assert.ok(alarm, 'Chrome alarm must be registered')
    console.log('Alarm due in ms:', alarm.scheduledTime - Date.now())
    await panel.close()
    await target.bringToFront()
    // No panel or user action is needed. Wait until Chrome's actual alarm due time.
    await new Promise(resolve => setTimeout(resolve, Math.max(100, alarm.scheduledTime - Date.now() + 1500)))
    const deadline = Date.now() + 30000
    let download: chrome.downloads.DownloadItem | undefined
    let diagnostics: unknown
    while (Date.now() < deadline) {
      const currentWorker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 })
      const items = await currentWorker.evaluate(() => chrome.downloads.search({ state: 'complete' }))
      download = items.find(item => item.byExtensionId === extensionId && item.mime.includes('spreadsheetml'))
      if (download) break
      diagnostics = await currentWorker.evaluate(async () => {
        const request = indexedDB.open('auto-ui-data', 1)
        const db: IDBDatabase = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
        const get = db.transaction('runs').objectStore('runs').getAll()
        const runs = await new Promise<any[]>((resolve, reject) => { get.onsuccess = () => resolve(get.result); get.onerror = () => reject(get.error) })
        db.close()
        return { runs, alarms: await chrome.alarms.getAll(), schedules: await chrome.storage.local.get('auto-ui-schedules-v1') }
      })
      if ((diagnostics as any).runs.some((run: any) => ['failed', 'interrupted', 'skipped'].includes(run.status))) break
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    assert.ok(download, 'Scheduled export missing: ' + JSON.stringify(diagnostics))
    const result = new ExcelJS.Workbook()
    await result.xlsx.readFile(download.filename)
    assert.equal(result.getWorksheet('Users')?.getCell('C2').value, 'john@example.com')
    assert.equal(result.getWorksheet('Users')?.getCell('C3').value, 'Not found')
    assert.equal(result.getWorksheet('Overview')?.getCell('A1').value, 'Keep me')
    const reopened = await context.newPage()
    await reopened.goto('chrome-extension://' + extensionId + '/index.html')
    await reopened.getByRole('button', { name: 'Run log', exact: true }).click()
    await reopened.getByText('Workflow completed', { exact: true }).waitFor({ timeout: 15000 })
    await reopened.getByRole('heading', { name: 'Run history' }).waitFor()
    await reopened.getByRole('button', { name: 'Schedules', exact: true }).click()
    await reopened.getByText('Disabled', { exact: true }).waitFor()
    const state = await reopened.evaluate(async () => chrome.runtime.sendMessage({ kind: 'AUTO_UI_RUNTIME_SCHEDULES' }))
    assert.equal(state.value.find((item: { id: string }) => item.id === scheduledId).nextAt, null)
    assert.equal(await target.locator('#user').inputValue(), 'user-is-browsing')
    const tabs = await reopened.evaluate(() => chrome.tabs.query({}))
    assert.equal(tabs.filter(tab => tab.url?.startsWith(url)).length, 1, 'Dedicated automation tab closed')
    assert.deepEqual(errors, [])
    // Real profile restart: the workbook, disabled one-time schedule, and run
    // history must remain available without a fresh upload.
    await context.close()
    context = await chromium.launchPersistentContext(join(temp, 'profile'), {
      headless: true, channel: 'chromium', executablePath: process.env.AUTO_UI_CHROMIUM || undefined,
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
      downloadsPath: join(temp, 'downloads'), viewport: { width: 420, height: 850 },
    })
    const restored = await context.newPage()
    await restored.goto('chrome-extension://' + extensionId + '/index.html')
    await restored.getByRole('button', { name: 'Data', exact: true }).click()
    await restored.getByRole('strong').filter({ hasText: /^Users\.xlsx$/ }).waitFor()
    await restored.getByRole('button', { name: 'Run log', exact: true }).click()
    await restored.getByText('Workflow completed', { exact: true }).waitFor({ timeout: 15000 })
    await restored.getByRole('heading', { name: 'Run history' }).waitFor()
    await restored.getByRole('button', { name: 'Schedules', exact: true }).click()
    await restored.getByText('Disabled', { exact: true }).waitFor()
  } finally {
    await context?.close()
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(temp, { force: true, recursive: true, maxRetries: 5, retryDelay: 250 })
  }
})
