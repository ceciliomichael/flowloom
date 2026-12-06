import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'
import type { Locator, Workflow } from '../src/engine/types'

test('tab navigation, pointer actions and focused typing run without additional locators', { timeout: 60000 }, async () => {
  let otherLoads = 0
  const server = createServer((request, response) => {
    if (request.url === '/other') otherLoads++
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.end(`<!doctype html><style>body{min-height:2500px} #bottom{margin-top:1500px}</style>
      <input id="text" /><button id="mouse">Mouse target</button><output id="result"></output><div id="bottom">Bottom</div>
      <script>
        let clicks = 0; let doubles = 0; let hovers = 0;
        mouse.addEventListener('click', () => mouse.dataset.clicks = String(++clicks));
        mouse.addEventListener('dblclick', () => mouse.dataset.doubles = String(++doubles));
        mouse.addEventListener('mouseover', () => mouse.dataset.hovers = String(++hovers));
        text.addEventListener('keydown', e => { if(e.key === 'Enter') result.textContent = text.value; });
      </script>`)
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  const temp = await mkdtemp(join(tmpdir(), 'auto-ui-actions-'))
  let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined
  try {
    const extension = join(temp, 'extension')
    await cp(resolve('dist'), extension, { recursive: true })
    const path = join(extension, 'manifest.json')
    const manifest = JSON.parse(await readFile(path, 'utf8'))
    manifest.host_permissions = ['http://127.0.0.1/*']
    await writeFile(path, JSON.stringify(manifest))
    context = await chromium.launchPersistentContext(join(temp, 'profile'), {
      headless: true, channel: 'chromium', executablePath: process.env.AUTO_UI_CHROMIUM || undefined,
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
    })
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15000 })
    const target = await context.newPage()
    await target.goto(url + '/start')
    // Chrome may skip a history entry that never received a user gesture.
    await target.locator('#text').click()
    const panel = await context.newPage()
    await panel.goto('chrome-extension://' + new URL(worker.url()).hostname + '/index.html')
    await panel.getByRole('heading', { name: 'Workflows', exact: true }).waitFor()
    const tabId = await worker.evaluate(async address => (await chrome.tabs.query({})).find(tab => tab.url === address)?.id, url + '/start')
    assert.notEqual(tabId, undefined)
    const element = (id: string, tag: string, role: string, label: string): Locator => ({
      id, name: id, origin: url, frameUrl: url + '/start', topFrame: true, tag, role, label,
      candidates: [{ kind: 'css', value: '#' + id }],
    })
    const elements = [element('text', 'input', 'textbox', ''), element('mouse', 'button', 'button', 'Mouse target'), element('bottom', 'div', '', '')]
    const workflow: Workflow = { id: 'commands', name: 'Browser command test', steps: [
      { action: 'navigate', url: url + '/other' },
      { action: 'assert', condition: { source: 'url', operator: 'equals', right: url + '/other' } },
      { action: 'go_back' },
      { action: 'wait_url', condition: { source: 'url', operator: 'equals', right: url + '/start' }, timeout: 5000 },
      { action: 'go_forward' },
      { action: 'assert', condition: { source: 'url', operator: 'equals', right: url + '/other' } },
      { action: 'refresh' },
      { action: 'go_back' },
      { action: 'assert', condition: { source: 'url', operator: 'equals', right: url + '/start' } },
      { action: 'fill', target: 'text', value: 'old value' },
      { action: 'clear_field', target: 'text' },
      { action: 'type_text', value: 'new value' },
      { action: 'press_focused', value: 'Enter' },
      { action: 'hover', target: 'mouse' },
      { action: 'double_click', target: 'mouse' },
      { action: 'scroll_page', pixels: 400 },
      { action: 'scroll_to', target: 'bottom' },
    ] }
    const started = await panel.evaluate(async input => chrome.runtime.sendMessage({ kind: 'AUTO_UI_RUNTIME_START', ...input }), { workflow, elements, tabId })
    assert.ok(started.ok, JSON.stringify(started))
    let state = await panel.evaluate(async () => (await chrome.runtime.sendMessage({ kind: 'AUTO_UI_RUNTIME_STATE' })).value)
    const deadline = Date.now() + 30000
    while (!['completed', 'failed', 'stopped'].includes(state?.status) && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 100))
      state = await panel.evaluate(async () => (await chrome.runtime.sendMessage({ kind: 'AUTO_UI_RUNTIME_STATE' })).value)
    }
    assert.equal(state.status, 'completed', JSON.stringify(state.logs))
    assert.equal(target.url(), url + '/start')
    assert.ok(otherLoads >= 2, 'Refresh must reload the page')
    assert.equal(await target.locator('#text').inputValue(), 'new value')
    assert.equal(await target.locator('#result').textContent(), 'new value')
    assert.equal(await target.locator('#mouse').getAttribute('data-clicks'), '2')
    assert.equal(await target.locator('#mouse').getAttribute('data-doubles'), '1')
    assert.equal(await target.locator('#mouse').getAttribute('data-hovers'), '1')
    assert.ok(await target.evaluate(() => window.scrollY) > 1000)
  } finally {
    await context?.close()
    await new Promise<void>(done => server.close(() => done()))
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
  }
})
