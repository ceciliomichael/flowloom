import type { Locator, LocatorCandidate } from '../engine/types'

const compact = (text: string) => text.trim().replace(/\s+/g, ' ').slice(0, 180)

export function pageIdentity(url: string): string {
  const parsed = new URL(url)
  return parsed.origin + parsed.pathname
}

export function roleOf(element: Element): string {
  const explicit = element.getAttribute('role')
  if (explicit) return explicit
  if (element instanceof HTMLButtonElement) return 'button'
  if (element instanceof HTMLAnchorElement && element.hasAttribute('href')) return 'link'
  if (element instanceof HTMLSelectElement) return 'combobox'
  if (element instanceof HTMLTextAreaElement) return 'textbox'
  if (element instanceof HTMLInputElement) {
    if (['button', 'submit', 'reset'].includes(element.type)) return 'button'
    if (['checkbox', 'radio'].includes(element.type)) return element.type
    return 'textbox'
  }
  if (element instanceof HTMLTableElement) return 'table'
  return ''
}

export function labelOf(element: Element): string {
  const aria = element.getAttribute('aria-label')
  if (aria) return compact(aria)
  const labelledBy = element.getAttribute('aria-labelledby')
  if (labelledBy) {
    const root = element.getRootNode() as Document | ShadowRoot
    const text = labelledBy.split(/\s+/).map(id => root.getElementById(id)?.textContent ?? '').join(' ')
    if (text.trim()) return compact(text)
  }
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
    if (element.labels?.length) return compact(Array.from(element.labels).map(label => label.textContent ?? '').join(' '))
    if (element instanceof HTMLInputElement && roleOf(element) === 'button') return compact(element.value)
    return compact(element.getAttribute('placeholder') || element.getAttribute('name') || '')
  }
  return compact(element.getAttribute('title') || element.textContent || '')
}

function roots(): (Document | ShadowRoot)[] {
  const result: (Document | ShadowRoot)[] = [document]
  for (let i = 0; i < result.length; i++) {
    for (const element of result[i].querySelectorAll('*')) {
      if (element.shadowRoot) result.push(element.shadowRoot)
    }
  }
  return result
}

function pathOf(element: Element): string {
  const parts: string[] = []
  let current: Element | null = element
  while (current && parts.length < 24) {
    const tag = CSS.escape(current.localName)
    if (current.id) {
      parts.unshift('#' + CSS.escape(current.id))
      break
    }
    const parent: Element | null = current.parentElement
    if (!parent) {
      parts.unshift(tag)
      break
    }
    const peers = Array.from(parent.children).filter(child => child.localName === current!.localName)
    parts.unshift(peers.length === 1 ? tag : tag + ':nth-of-type(' + (peers.indexOf(current) + 1) + ')')
    current = parent
  }
  return parts.join(' > ')
}

export function captureLocator(element: Element): Locator {
  const tag = element.localName
  const role = roleOf(element)
  const label = labelOf(element)
  const candidates: LocatorCandidate[] = []
  const add = (kind: LocatorCandidate['kind'], value: string) => {
    if (value && !candidates.some(item => item.kind === kind && item.value === value)) candidates.push({ kind, value })
  }
  if (element.id) add('css', '#' + CSS.escape(element.id))
  for (const attribute of ['data-testid', 'data-test', 'data-qa', 'name', 'aria-label']) {
    const value = element.getAttribute(attribute)
    if (value) add('css', CSS.escape(tag) + '[' + attribute + '="' + CSS.escape(value) + '"]')
  }
  if (label && ['button', 'link', 'checkbox', 'radio', 'textbox', 'combobox'].includes(role)) add('text', label)
  add('css', pathOf(element))
  const name = label || element.id || element.getAttribute('name') || tag
  return {
    id: '', name, origin: location.origin, frameUrl: pageIdentity(location.href),
    topFrame: window === window.top, tag, role, label, candidates,
  }
}

export class AmbiguousLocatorError extends Error {}

export function resolveLocator(locator: Locator): Element | null {
  const allRoots = roots()
  let ambiguous = false
  const candidates = locator.candidates
  for (const candidate of candidates) {
    const matching = new Set<Element>()
    for (const root of allRoots) {
      const selector = candidate.kind === 'css' ? candidate.value : CSS.escape(locator.tag)
      let elements: NodeListOf<Element>
      try { elements = root.querySelectorAll(selector) }
      catch { continue }
      for (const element of elements) {
        if (element.localName !== locator.tag || (locator.role && roleOf(element) !== locator.role)) continue
        if (candidate.kind === 'text' && labelOf(element) !== candidate.value) continue
        // A stale positional locator must not silently select a different labelled control.
        if (locator.label && ['button', 'link', 'checkbox', 'radio', 'textbox', 'combobox'].includes(locator.role)
            && labelOf(element) !== locator.label) continue
        matching.add(element)
      }
    }
    if (matching.size === 1) return [...matching][0]
    if (matching.size > 1) ambiguous = true
  }
  if (ambiguous) throw new AmbiguousLocatorError('More than one element matches ' + locator.name + '; capture a more specific element')
  return null
}
