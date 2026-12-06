import { isInteraction, type Condition, type DataValue, type Interaction, type Locator, type Step } from '../engine/types'
import { display, resolveValue } from '../engine/expressions'
import type { ContentRequest, ContentResponse } from './messages'

export const isExtension = () => typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id && chrome.tabs)

function websiteUrl(address: string | undefined): string | undefined {
  if (!address || !/^https?:\/\//i.test(address.trim())) return undefined
  try {
    const url = new URL(address)
    return ['http:', 'https:'].includes(url.protocol) && url.hostname ? url.href : undefined
  } catch {
    return undefined
  }
}

export const manualStartHint = 'Open an HTTP or HTTPS page, or start the workflow with Navigate to an absolute HTTP or HTTPS URL.'

// Manual runs need a real tab. A non-website tab can be navigated without
// requesting permission to its current, restricted URL.
export function manualStartSite(steps: Step[], tab: Pick<chrome.tabs.Tab, 'id' | 'url'> | null): string | undefined {
  if (tab?.id === undefined) return undefined
  const current = websiteUrl(tab.url)
  if (current) return current
  const first = steps[0]
  if (first?.action !== 'navigate') return undefined
  try {
    return websiteUrl(display(resolveValue(first.url, Object.create(null))))
  } catch {
    return undefined
  }
}

export function sitePattern(url: string): string {
  const parsed = new URL(url)
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Open an HTTP or HTTPS website first')
  return parsed.protocol + '//' + parsed.hostname + '/*'
}

export async function activeTab(): Promise<chrome.tabs.Tab | null> {
  if (!isExtension()) return null
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  return tab ?? null
}

export async function grantSites(urls: string[]): Promise<void> {
  if (!isExtension()) throw new Error('Load the built extension in Chrome first')
  const origins = [...new Set(urls.map(sitePattern))]
  if (!origins.length) return
  const allowed = await chrome.permissions.request({ origins })
  if (!allowed) throw new Error('Website access was not granted')
}

export function planSites(steps: Step[], elements: Locator[]) {
  const sites = new Set<string>()
  const datasets = new Set<string>()
  let browser = false
  let confirmation = false
  function inspectCondition(condition: Condition) {
    if (typeof condition === 'string' || condition.source === 'value') return
    browser = true
    if (condition.source === 'element') {
      const locator = elements.find(item => item.id === condition.target)
      if (!locator) throw new Error('Unknown captured element: ' + condition.target)
      sites.add(locator.origin)
    }
  }
  function visit(list: Step[]) {
    for (const step of list) {
      if (isInteraction(step)) {
        browser = true
        const locator = elements.find(item => item.id === step.target)
        if (!locator) throw new Error('Unknown captured element: ' + step.target)
        sites.add(locator.origin)
      } else if (step.action === 'navigate') {
        browser = true
        if (typeof step.url === 'string' && /^https?:\/\//i.test(step.url)) sites.add(step.url)
      } else if (step.action === 'get_url' || step.action === 'refresh' || step.action === 'go_back' || step.action === 'go_forward' || step.action === 'press_focused' || step.action === 'type_text' || step.action === 'scroll_page') {
        browser = true
      } else if (step.action === 'if') {
        inspectCondition(step.condition)
        visit(step.then)
        visit(step.else)
      } else if (step.action === 'while') {
        inspectCondition(step.condition)
        visit(step.body)
      } else if (step.action === 'assert' || step.action === 'compare' || step.action === 'wait_url') {
        inspectCondition(step.condition)
      } else if (step.action === 'foreach' || step.action === 'foreach_row' || step.action === 'repeat') {
        visit(step.body)
      } else if (step.action === 'import' || step.action === 'open_workbook') {
        datasets.add(step.dataset)
      } else if (step.action === 'confirm') {
        confirmation = true
      }
    }
  }
  visit(steps)
  return { browser, sites: [...sites], datasets: [...datasets], confirmation }
}

export async function requireSites(urls: string[]) {
  const origins = [...new Set(urls.map(sitePattern))]
  if (origins.length && !await chrome.permissions.contains({ origins })) {
    throw new Error('Website permission required. Grant the sites from the workflow or schedule editor.')
  }
}

export async function getCurrentUrl(tabId: number, signal: AbortSignal, timeout = 30000): Promise<string> {
  signal.throwIfAborted()
  const deadline = Date.now() + timeout
  do {
    signal.throwIfAborted()
    const tab = await chrome.tabs.get(tabId)
    if (tab.status !== 'loading' && !tab.pendingUrl) {
      if (!tab.url || !websiteUrl(tab.url)) throw new Error('Current tab is not an HTTP or HTTPS website')
      return tab.url
    }
    if (Date.now() >= deadline) break
    await sleep(Math.min(200, deadline - Date.now()), signal)
  } while (Date.now() < deadline)
  throw new Error('Timed out waiting for the current website URL')
}

export async function browserCommand(tabId: number, action: 'refresh' | 'go_back' | 'go_forward', signal: AbortSignal) {
  const current = await getCurrentUrl(tabId, signal)
  await requireSites([current])
  signal.throwIfAborted()
  if (action === 'refresh') await chrome.tabs.reload(tabId)
  else if (action === 'go_back') await chrome.tabs.goBack(tabId)
  else await chrome.tabs.goForward(tabId)
  await sleep(250, signal)
  await requireSites([await getCurrentUrl(tabId, signal)])
}

export async function pressFocused(tabId: number, key: string, signal: AbortSignal) {
  const url = await getCurrentUrl(tabId, signal)
  await requireSites([url])
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] })
  signal.throwIfAborted()
  const response = await send(tabId, 0, { kind: 'AUTO_UI_PRESS_FOCUSED', key })
  if (!response.ok) throw new Error(response.error)
}

export async function typeText(tabId: number, text: string, signal: AbortSignal) {
  const url = await getCurrentUrl(tabId, signal)
  await requireSites([url])
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] })
  signal.throwIfAborted()
  const response = await send(tabId, 0, { kind: 'AUTO_UI_TYPE_TEXT', text })
  if (!response.ok) throw new Error(response.error)
}

export async function scrollPage(tabId: number, pixels: number, signal: AbortSignal) {
  await requireSites([await getCurrentUrl(tabId, signal)])
  signal.throwIfAborted()
  await chrome.scripting.executeScript({ target: { tabId }, func: amount => window.scrollBy({ top: amount, behavior: 'instant' }), args: [pixels] })
}

interface Frame {
  frameId: number
  url: string
  top: boolean
}

async function inject(tabId: number): Promise<Frame[]> {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content.js'] })
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] })
  }
  const frames = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => ({ url: location.origin + location.pathname, top: window === window.top }),
  }).catch(() => chrome.scripting.executeScript({
    target: { tabId }, func: () => ({ url: location.origin + location.pathname, top: true }),
  }))
  return frames.flatMap(frame => frame.result ? [{ frameId: frame.frameId, ...frame.result }] : [])
}

async function send(tabId: number, frameId: number, message: ContentRequest): Promise<ContentResponse> {
  const response = await chrome.tabs.sendMessage(tabId, message, { frameId }) as ContentResponse | undefined
  if (!response) throw new Error('Page did not respond to Flowloom')
  return response
}

export async function startPicker(tabId: number, token: string): Promise<number[]> {
  const frames = await inject(tabId)
  const started = await Promise.allSettled(frames.map(async frame => {
    const response = await send(tabId, frame.frameId, { kind: 'AUTO_UI_PICK_START', token })
    if (!response.ok) throw new Error(response.error)
    return frame.frameId
  }))
  const ids = started.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
  if (!ids.length) throw new Error('Cannot start picker on this page')
  return ids
}

export async function stopPicker(tabId: number, frames: number[]): Promise<void> {
  await Promise.allSettled(frames.map(frameId => send(tabId, frameId, { kind: 'AUTO_UI_PICK_STOP' })))
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const aborted = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', aborted)
      resolve()
    }, ms)
    signal.addEventListener('abort', aborted, { once: true })
  })
}

export async function navigate(tabId: number, address: string, signal: AbortSignal): Promise<void> {
  const tab = await chrome.tabs.get(tabId)
  if (!address.trim()) throw new Error('Navigation URL is empty')
  let target: URL
  try { target = new URL(address) }
  catch {
    if (!tab.url || !/^https?:\/\//i.test(tab.url)) throw new Error('A relative URL requires an existing HTTP or HTTPS page')
    target = new URL(address, tab.url)
  }
  if (!await chrome.permissions.contains({ origins: [sitePattern(target.href)] })) {
    throw new Error('Website permission required: ' + target.origin)
  }
  signal.throwIfAborted()
  await chrome.tabs.update(tabId, { url: target.href })
  const deadline = Date.now() + 30000
  do {
    await sleep(200, signal)
    const current = await chrome.tabs.get(tabId)
    if (current.status === 'complete' && !current.pendingUrl && current.url) {
      if (!await chrome.permissions.contains({ origins: [sitePattern(current.url)] })) {
        throw new Error('Redirected to a website without permission')
      }
      return
    }
  } while (Date.now() < deadline)
  throw new Error('Navigation timed out')
}

export async function interact(tabId: number, step: Interaction, locator: Locator, value: DataValue, signal: AbortSignal): Promise<DataValue> {
  const timeout = step.action === 'wait' ? step.timeout : step.action === 'read' && step.mode === 'exists' ? 0 : 10000
  const deadline = Date.now() + timeout
  let lastError = 'Element is not available'
  do {
    signal.throwIfAborted()
    const tab = await chrome.tabs.get(tabId)
    if (tab.status === 'loading') {
      lastError = 'Page is still loading'
    } else {
      let frames: Frame[] = []
      try { frames = await inject(tabId) }
      catch (error) { lastError = error instanceof Error ? error.message : String(error) }
      const matches = frames.filter(frame => locator.topFrame ? frame.top : !frame.top && frame.url === locator.frameUrl)
      if (matches.length > 1) throw new Error('Multiple matching frames; capture a uniquely identifiable frame')
      if (matches.length === 1) {
        signal.throwIfAborted()
        // Never retry a message that may have already performed a write.
        const response = await send(tabId, matches[0].frameId, { kind: 'AUTO_UI_INTERACT', step, locator, value })
        if (response.ok) return response.value
        if (!response.missing) throw new Error(response.error)
        lastError = response.error
      } else if (frames.length) {
        lastError = 'Captured frame is not present or accessible'
      }
    }
    if (Date.now() >= deadline) break
    await sleep(250, signal)
  } while (Date.now() <= deadline)
  throw new Error(lastError)
}
