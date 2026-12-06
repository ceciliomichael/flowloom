import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'
import ExcelJS from 'exceljs'
import type { Locator, Workflow } from '../src/engine/types'

test('packaged extension captures, edits, executes and persists workbooks', { timeout: 150000 }, async () => {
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
    let panel = await context.newPage()
    const errors: string[] = []
    panel.on('pageerror', error => errors.push(error.message))
    await panel.goto('chrome-extension://' + extensionId + '/index.html')
    await panel.getByRole('heading', { name: 'Workflows', exact: true }).waitFor()
    assert.equal(await panel.getByRole('heading', { name: 'Flowloom', exact: true }).count(), 0)
    assert.equal(await panel.getByText('Local', { exact: true }).count(), 0)
    assert.equal(await panel.getByText('Local workspace', { exact: true }).count(), 0)
    assert.equal(await panel.locator('header img').count(), 0)
    const installedManifest = await worker.evaluate(() => chrome.runtime.getManifest())
    assert.equal(installedManifest.name, 'Flowloom')
    assert.ok(installedManifest.icons?.['128'])
    const icon = await panel.evaluate(async () => {
      const image = new Image()
      image.src = chrome.runtime.getURL('icons/icon128.png')
      await image.decode()
      return [image.naturalWidth, image.naturalHeight]
    })
    assert.deepEqual(icon, [128, 128])
    const themeToggle = panel.getByRole('button', { name: 'Toggle color theme' })
    await themeToggle.click()
    assert.equal(await panel.locator('html').getAttribute('data-theme'), 'dark')
    await themeToggle.click()
    assert.equal(await panel.locator('html').getAttribute('data-theme'), 'light')
    const categoryTrigger = panel.getByRole('button', { name: 'Action category', exact: true })
    await categoryTrigger.hover()
    assert.equal(await categoryTrigger.locator('[role="tooltip"]').count(), 0)
    await categoryTrigger.click()
    const allCategories = panel.getByRole('option', { name: 'All action categories', exact: true })
    await allCategories.hover()
    assert.equal(await allCategories.locator('[role="tooltip"]').count(), 0)
    await allCategories.click()
    await panel.getByRole('button', { name: 'New action', exact: true }).click()
    await panel.getByRole('option', { name: 'Browser · Get current URL', exact: true }).click()
    await panel.getByRole('button', { name: 'Add', exact: true }).click()
    assert.equal(await panel.getByRole('textbox', { name: 'Save URL into variable', exact: true }).inputValue(), 'currentUrl')
    assert.equal(await panel.getByRole('button', { name: 'Captured element', exact: true }).count(), 0)
    await panel.getByRole('button', { name: 'Delete step', exact: true }).click()
    await panel.getByRole('button', { name: 'Action category', exact: true }).click()
    await panel.getByRole('option', { name: 'Conditions', exact: true }).click()
    await panel.getByRole('button', { name: 'New action', exact: true }).click()
    await panel.getByRole('option', { name: 'Conditions · If', exact: true }).click()
    await panel.getByRole('button', { name: 'Add', exact: true }).click()
    const conditionStep = panel.locator('[data-step-path="1"]')
    assert.match(await panel.getByRole('button', { name: 'Condition source', exact: true }).innerText(), /Website domain/)
    await panel.getByRole('textbox', { name: 'Expected value', exact: true }).fill('127.0.0.1')
    assert.equal(await conditionStep.getAttribute('data-selected'), 'true')
    const selectedStyle = await conditionStep.evaluate(element => {
      const card = element.lastElementChild!
      const header = card.firstElementChild!
      const sample = document.createElement('span')
      sample.style.backgroundColor = 'var(--ss-selected)'
      card.append(sample)
      const selected = getComputedStyle(sample).backgroundColor
      sample.remove()
      return { background: getComputedStyle(header).backgroundColor, selected, border: getComputedStyle(card).borderTopColor }
    })
    assert.equal(selectedStyle.background, selectedStyle.selected)
    assert.equal(selectedStyle.border, 'rgba(0, 0, 0, 0)')
    assert.equal(await panel.getByRole('button', { name: 'Add inside block', exact: true }).count(), 0)
    assert.equal(await panel.getByRole('button', { name: 'Insert action after', exact: true }).count(), 0)
    assert.equal(await panel.getByRole('button', { name: 'Add', exact: true }).count(), 1)
    await panel.getByRole('button', { name: 'Action category', exact: true }).click()
    await panel.getByRole('option', { name: 'Conditions', exact: true }).click()
    await panel.getByRole('button', { name: 'New action', exact: true }).click()
    await panel.getByRole('option', { name: 'Conditions · If', exact: true }).click()
    await panel.getByRole('button', { name: 'Add', exact: true }).click()
    const nestedCondition = panel.locator('[data-step-path="1.then.1"]')
    await panel.locator('[data-boundary-path="1.then.1:end"]').getByRole('button', { name: 'Add Else', exact: true }).click()
    await panel.getByRole('button', { name: 'New action', exact: true }).click()
    await panel.getByRole('option', { name: 'Control · End workflow', exact: true }).click()
    await panel.getByRole('button', { name: 'Add', exact: true }).click()
    assert.equal(await panel.locator('[data-step-path="1.then.1.else.1"]').count(), 1)
    assert.equal(await panel.locator('[data-step-path]').count(), 3)
    // Selecting the matching End if inserts outside the block using the same Add control.
    await panel.locator('[data-boundary-path="1:end"]').getByRole('button', { name: /^End if/ }).click()
    await panel.getByRole('button', { name: 'New action', exact: true }).click()
    await panel.getByRole('option', { name: 'Control · Log value', exact: true }).click()
    await panel.getByRole('button', { name: 'Add', exact: true }).click()
    await panel.locator('[data-step-path="2"]').getByRole('button', { name: 'Delete step', exact: true }).click()
    // Restore the sequential draft across a panel reload.
    await panel.reload()
    await panel.locator('[data-step-path="1.then.1.else.1"]').waitFor()
    assert.equal(await nestedCondition.count(), 1)
    assert.equal(await panel.locator('[data-boundary="end_if"]').count(), 2)
    const widths = await panel.locator('[data-step-path], [data-boundary]').evaluateAll(elements => elements.map(element => element.getBoundingClientRect().width))
    assert.ok(widths.every(width => Math.abs(width - widths[0]) < 1), 'Nested actions must have equal width')
    const rails = await panel.locator('[data-step-path], [data-boundary]').evaluateAll(elements => elements.map(element => {
      const rail = element.firstElementChild!
      const circle = rail.firstElementChild!.getBoundingClientRect()
      const bounds = rail.getBoundingClientRect()
      const line = getComputedStyle(rail, '::after')
      return { center: circle.top + circle.height / 2, end: bounds.bottom - parseFloat(line.bottom), content: line.content }
    }))
    for (let i = 0; i < rails.length - 1; i++) {
      assert.ok(Math.abs(rails[i].end - rails[i + 1].center) < 1, 'Rail must connect to the next step number')
    }
    assert.equal(rails.at(-1)!.content, 'none', 'Rail must stop at the last step')
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    assert.match(await panel.getByRole('textbox', { name: 'Workflow script' }).inputValue(), /source: domain/)
    assert.match(await panel.getByRole('textbox', { name: 'Workflow script' }).inputValue(), /right: 127\.0\.0\.1/)
    assert.match(await panel.getByRole('textbox', { name: 'Workflow script' }).inputValue(), /else:\s*\n\s*- action: stop/)
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
    if (await conditionStep.getByRole('button', { name: /^If/ }).first().getAttribute('aria-expanded') === 'false') await conditionStep.getByRole('button', { name: /^If/ }).first().click()
    panel.once('dialog', dialog => dialog.accept())
    await conditionStep.getByRole('button', { name: 'Delete step', exact: true }).click()
    await panel.getByRole('button', { name: 'Action category', exact: true }).click()
    await panel.getByRole('option', { name: 'All action categories', exact: true }).click()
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
    await panel.getByRole('option', { name: 'Variables · Set variable', exact: true }).click()
    await panel.getByRole('button', { name: 'Add', exact: true }).click()
    await panel.getByText('Variable name', { exact: true }).waitFor()
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    assert.match(await panel.getByRole('textbox', { name: 'Workflow script' }).inputValue(), /action: set/)
    await panel.getByRole('textbox', { name: 'Workflow script' }).fill('name: Browser test\nsteps:\n  - action: set\n    into: result\n    value: 42\n  - action: assert\n    condition: result == 42')
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
    await panel.getByRole('button', { name: /Assert condition/ }).waitFor()
    const initialScript = 'name: Browser test\nsteps:\n  - action: set\n    into: result\n    value: 42\n  - action: assert\n    condition: result == 42'
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    await panel.getByRole('textbox', { name: 'Workflow script' }).fill(initialScript.replace('Browser test', 'Saved baseline'))
    // Drafts are recoverable after a real panel close, but do not reach permanent storage.
    await panel.getByRole('button', { name: 'Save', exact: true }).click()
    await panel.getByText(/top-level actions · Saved/).waitFor()
    const committed = await worker.evaluate(async () => (await chrome.storage.local.get('auto-ui-workspace-v1'))['auto-ui-workspace-v1'])
    assert.equal(committed.workflows[0].name, 'Saved baseline')
    await panel.getByRole('textbox', { name: 'Workflow script' }).fill(initialScript)
    await panel.getByText(/top-level actions · Unsaved/).waitFor()
    assert.deepEqual(await worker.evaluate(async () => (await chrome.storage.local.get('auto-ui-workspace-v1'))['auto-ui-workspace-v1']), committed)
    await panel.getByRole('textbox', { name: 'Workflow script' }).press('Control+s')
    await panel.getByText(/top-level actions · Saved/).waitFor()
    const saved = await worker.evaluate(async () => (await chrome.storage.local.get('auto-ui-workspace-v1'))['auto-ui-workspace-v1'])
    assert.equal(saved.workflows[0].name, 'Browser test')
    const unfinished = 'name: unfinished\nsteps: ['
    await panel.getByRole('textbox', { name: 'Workflow script' }).fill(unfinished)
    await panel.getByRole('textbox', { name: 'Workflow script' }).press('Control+s')
    await panel.getByText('Fix the invalid YAML before saving.', { exact: true }).waitFor()
    assert.deepEqual(await worker.evaluate(async () => (await chrome.storage.local.get('auto-ui-workspace-v1'))['auto-ui-workspace-v1']), saved)
    await panel.getByRole('button', { name: 'Elements', exact: true }).click()
    await panel.waitForFunction(async () => {
      const state = (await chrome.storage.session.get('flowloom-session-panel'))['flowloom-session-panel']
      return state?.view === 'elements' && Object.values(state.editors).some((editor: any) => editor.script?.error)
    })
    await panel.close()
    panel = await context.newPage()
    panel.on('pageerror', error => errors.push(error.message))
    await panel.goto('chrome-extension://' + extensionId + '/index.html')
    await panel.getByRole('heading', { name: 'Elements', exact: true }).waitFor()
    await panel.getByRole('button', { name: 'Workflows', exact: true }).click()
    assert.equal(await panel.getByRole('textbox', { name: 'Workflow script' }).inputValue(), unfinished)
    await panel.getByRole('textbox', { name: 'Workflow script' }).fill(initialScript)
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
    // Verify successful clipboard feedback, its reset, and failure handling
    // without depending on access to the host machine's system clipboard.
    await panel.evaluate(() => {
      const state = globalThis as typeof globalThis & { copiedText?: string; rejectCopy?: boolean }
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: Object.getOwnPropertyDescriptor({
          async write(text: string) {
            if (state.rejectCopy) throw new Error('Clipboard denied by test')
            state.copiedText = text
          },
        }, 'write')?.value,
      })
    })
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    const copySource = panel.getByRole('textbox', { name: 'Workflow script' })
    const reference = panel.getByRole('button', { name: 'Scripting reference', exact: true })
    assert.equal(await reference.locator('[role="tooltip"]').count(), 0)
    assert.equal(await reference.getAttribute('aria-expanded'), 'false')
    await reference.click()
    assert.equal(await reference.getAttribute('aria-expanded'), 'true')
    const referenceBody = panel.getByRole('region', { name: 'Scripting reference', exact: true })
    await referenceBody.getByRole('button', { name: 'Copy code', exact: true }).click()
    await referenceBody.getByRole('button', { name: 'Copied', exact: true }).waitFor()
    assert.equal(await panel.evaluate(() => (globalThis as typeof globalThis & { copiedText?: string }).copiedText), await referenceBody.locator('pre code').textContent())
    await reference.click()
    assert.equal(await reference.getAttribute('aria-expanded'), 'false')
    const copy = panel.getByRole('button', { name: 'Copy', exact: true })
    await copy.hover()
    assert.equal(await copy.locator('..').locator('[role="tooltip"]').count(), 0)
    await copy.click()
    await panel.getByRole('button', { name: 'Copied!', exact: true }).waitFor()
    assert.equal(await panel.evaluate(() => (globalThis as typeof globalThis & { copiedText?: string }).copiedText), await copySource.inputValue())
    await copy.waitFor()
    await panel.evaluate(() => { (globalThis as typeof globalThis & { rejectCopy?: boolean }).rejectCopy = true })
    await copy.click()
    await panel.getByText('Clipboard denied by test', { exact: true }).waitFor()
    assert.equal(await panel.getByRole('button', { name: 'Copied!', exact: true }).count(), 0)
    await panel.getByRole('button', { name: 'Dismiss message', exact: true }).click()
    await panel.evaluate(() => { (globalThis as typeof globalThis & { rejectCopy?: boolean }).rejectCopy = false })
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
    const deleteWorkflow = panel.getByRole('button', { name: 'Delete workflow', exact: true })
    await deleteWorkflow.hover()
    const deleteTooltip = panel.getByRole('tooltip', { name: 'Delete workflow', exact: true })
    await deleteTooltip.waitFor()
    const tooltipPosition = await deleteTooltip.evaluate(async element => {
      const initial = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      const transition = style.transitionProperty
      const transform = style.transform
      await new Promise(resolve => setTimeout(resolve, 250))
      const settled = element.getBoundingClientRect()
      return { transition, transform, shift: Math.hypot(settled.x - initial.x, settled.y - initial.y) }
    })
    assert.equal(tooltipPosition.transition, 'opacity', 'Tooltip must not animate its position')
    assert.equal(tooltipPosition.transform, 'none', 'Floating tooltip must not inherit the fallback translation')
    assert.ok(tooltipPosition.shift < 1, 'Tooltip should appear at its final position immediately')
    assert.equal(await panel.locator('[title]').count(), 0, 'No native title tooltips in the application')
    const runButton = panel.getByRole('button', { name: 'Run workflow', exact: true })
    const blank = await context.newPage()
    await blank.goto('about:blank')
    await blank.bringToFront()
    await panel.getByText('No accessible website', { exact: true }).waitFor()
    assert.equal(await runButton.isDisabled(), true)
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    const script = panel.getByRole('textbox', { name: 'Workflow script' })
    const originalScript = await script.inputValue()
    await script.fill('name: Navigate later\nsteps:\n  - action: log\n    value: first\n  - action: navigate\n    url: ' + url)
    assert.equal(await runButton.isDisabled(), true)
    await script.fill('name: Relative navigation\nsteps:\n  - action: navigate\n    url: /users')
    assert.equal(await runButton.isDisabled(), true)
    await script.fill('name: Start from blank\nsteps:\n  - action: navigate\n    url: ' + url + '\n  - action: get_url\n    into: currentUrl\n  - action: assert\n    condition: currentUrl == "' + url + '/"\n  - action: if\n    condition: currentUrl == "' + url + '/"\n    then:\n      - action: get_url\n        into: branchUrl\n    else:\n      - action: set\n        into: branchUrl\n        value: Wrong branch\n  - action: assert\n    condition: currentUrl == branchUrl')
    assert.equal(await runButton.isEnabled(), true)
    await runButton.click()
    await blank.waitForURL(url + '/')
    await panel.getByText('Workflow completed', { exact: true }).waitFor({ timeout: 15000 })
    await blank.close()
    await target.bringToFront()
    await panel.getByRole('button', { name: 'Workflows', exact: true }).click()
    await script.fill(originalScript)
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
    await panel.getByText('127.0.0.1', { exact: true }).waitFor()
    assert.equal(await runButton.isEnabled(), true)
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
    assert.deepEqual(await action({ action: 'clear_field' }, user), { ok: true, value: null })
    const focused = await panel.evaluate(tabId => chrome.tabs.sendMessage(tabId, { kind: 'AUTO_UI_TYPE_TEXT', text: 'john@example.com' }, { frameId: 0 }), tabId)
    assert.deepEqual(focused, { ok: true, value: null })
    assert.equal(await target.locator('#user').inputValue(), 'john@example.com')
    assert.deepEqual(await panel.evaluate(tabId => chrome.tabs.sendMessage(tabId, { kind: 'AUTO_UI_PRESS_FOCUSED', key: 'Enter' }, { frameId: 0 }), tabId), { ok: true, value: null })
    assert.equal(await target.locator('#result').textContent(), 'john@example.com')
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
    // Bind an uncaptured nested action without appending a new step or changing
    // its value. Global picking above still adds a new action.
    await panel.getByRole('button', { name: 'Workflows', exact: true }).click()
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    await panel.getByRole('textbox', { name: 'Workflow script' }).fill(`name: Assign and reorder
steps:
  - action: log
    value: first
  - action: foreach
    source: '["dogs"]'
    item: upn
    body:
      - action: fill
        target: ""
        value: =upn
  - action: log
    value: last
`)
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
    const loop = panel.locator('[data-step-path="2"]')
    assert.equal(await loop.count(), 1)
    const nested = panel.locator('[data-step-path="2.1"]')
    await nested.getByRole('button', { name: /Fill field/ }).click()
    await target.bringToFront()
    await panel.getByRole('button', { name: 'Pick element for this step', exact: true }).click()
    await target.waitForFunction(() => Boolean(document.querySelector('html > div[style*="2147483647"]')))
    await target.locator('#user').hover()
    await target.locator('#user').click()
    await capture.waitFor()
    assert.equal(await capture.getByRole('button', { name: 'Interaction', exact: true }).count(), 0)
    await capture.getByRole('textbox', { name: 'Script reference ID' }).fill('assigned_user')
    await capture.getByRole('button', { name: 'Assign to step', exact: true }).click()
    await capture.waitFor({ state: 'hidden' })
    assert.match(await panel.getByRole('button', { name: 'Captured element', exact: true }).innerText(), /assigned_user/)
    assert.match(await panel.getByRole('button', { name: 'Value variable', exact: true }).innerText(), /upn/)
    assert.equal(await panel.locator('[data-step-path]').count(), 4)
    // Close the loop card and drag a collapsed step to the end. Check the
    // insertion indicator before releasing, and ensure YAML reflects the move.
    await nested.getByRole('button', { name: /Fill field/ }).click()
    const first = panel.locator('[data-step-path="1"]')
    const last = panel.locator('[data-step-path="3"]')
    const handle = first.getByRole('button', { name: 'Drag to reorder', exact: true })
    await handle.scrollIntoViewIfNeeded()
    const dragData = await panel.evaluateHandle(() => new DataTransfer())
    await handle.dispatchEvent('dragstart', { dataTransfer: dragData })
    assert.equal(await first.getAttribute('data-dragging'), 'true')
    const bounds = await last.boundingBox()
    assert.ok(bounds)
    await last.dispatchEvent('dragover', { dataTransfer: dragData, clientX: bounds.x + 20, clientY: bounds.y + bounds.height - 4 })
    assert.equal(await last.getAttribute('data-drop'), 'after')
    await last.dispatchEvent('drop', { dataTransfer: dragData, clientX: bounds.x + 20, clientY: bounds.y + bounds.height - 4 })
    await handle.dispatchEvent('dragend', { dataTransfer: dragData })
    assert.equal(await panel.locator('[data-drop]').count(), 0)
    assert.equal(await panel.locator('[data-step-path] button[aria-expanded="true"]').count(), 0, 'Dragging collapsed steps must not expand them')
    await handle.hover()
    assert.equal(await handle.evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)')
    const hoverBounds = await handle.evaluate(element => {
      const header = element.parentElement!
      const card = header.parentElement!
      const dragBounds = element.getBoundingClientRect()
      const headerBounds = header.getBoundingClientRect()
      const cardBounds = card.getBoundingClientRect()
      return {
        hover: getComputedStyle(header).backgroundColor,
        fullHeight: Math.abs(dragBounds.height - headerBounds.height) < 1,
        fullWidth: Math.abs(headerBounds.width - (cardBounds.width - card.clientLeft - parseFloat(getComputedStyle(card).borderRightWidth))) < 1,
      }
    })
    assert.notEqual(hoverBounds.hover, 'rgba(0, 0, 0, 0)')
    assert.ok(hoverBounds.fullHeight, 'Drag handle must occupy the full header height')
    assert.ok(hoverBounds.fullWidth, 'Hover must cover the entire card header')
    await panel.getByRole('button', { name: 'Script', exact: true }).click()
    const reordered = await panel.getByRole('textbox', { name: 'Workflow script' }).inputValue()
    assert.ok(reordered.indexOf('action: foreach') < reordered.indexOf('value: last'))
    assert.ok(reordered.indexOf('value: last') < reordered.indexOf('value: first'))
    assert.match(reordered, /target: assigned_user/)
    assert.match(reordered, /value: =upn/)
    await panel.getByRole('button', { name: 'Visual', exact: true }).click()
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
