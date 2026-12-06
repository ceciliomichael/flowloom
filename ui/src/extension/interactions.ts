import type { DataValue, Interaction, Locator } from '../engine/types'
import { display } from '../engine/expressions'
import { pageIdentity, resolveLocator } from './locator'
import { pressKey, typeText } from './keyboard'
import type { ContentResponse } from './messages'

function ensureEditable(element: Element) {
  if (element instanceof HTMLInputElement && ['password', 'file', 'hidden'].includes(element.type)) {
    throw new Error('Password, file and hidden inputs are not supported by this action')
  }
  if (element.matches(':disabled') || element.getAttribute('aria-disabled') === 'true') throw new Error('Element is disabled')
  if ('readOnly' in element && element.readOnly) throw new Error('Element is read-only')
}

function inputEvents(element: Element) {
  element.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  element.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
}

function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype
    : element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLSelectElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
  if (!setter) throw new Error('Unable to set native field value')
  setter.call(element, value)
  inputEvents(element)
}

function readTable(element: Element): DataValue {
  if (!(element instanceof HTMLTableElement)) throw new Error('Select an HTML table to extract rows')
  const rows = Array.from(element.rows)
  if (!rows.length) return []
  const header = rows[0]
  const hasHeader = header.querySelector('th') !== null
  const names = Array.from(header.cells).map((cell, index) => {
    const name = hasHeader ? cell.innerText.trim() : ''
    return name || 'Column ' + (index + 1)
  })
  const used = new Set<string>()
  const columns = names.map((name, index) => {
    const key = used.has(name) || ['__proto__', 'constructor', 'prototype'].includes(name) ? name + ' ' + (index + 1) : name
    used.add(key)
    return key
  })
  return rows.slice(hasHeader ? 1 : 0, 10001).map(row => Object.fromEntries(columns.map((name, index) => [name, row.cells[index]?.innerText.trim() ?? ''])))
}

function focusedElement(): HTMLElement {
  let element = document.activeElement
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement
  if (!(element instanceof HTMLElement) || element instanceof HTMLIFrameElement) throw new Error('No supported focused element in the main page; capture the field inside its frame')
  ensureEditable(element)
  return element
}

export function performFocusedKey(key: string): ContentResponse {
  try {
    pressKey(focusedElement(), key)
    return { ok: true, value: null }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export function performTypeText(text: string): ContentResponse {
  try {
    typeText(focusedElement(), text)
    return { ok: true, value: null }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export function performInteraction(step: Interaction, locator: Locator, value: DataValue): ContentResponse {
  try {
    if (locator.origin !== location.origin) throw new Error('Element belongs to another website')
    if (locator.frameUrl !== pageIdentity(location.href)) {
      throw new Error('Element belongs to another page or frame: ' + locator.frameUrl)
    }
    const element = resolveLocator(locator)
    if (!element) {
      if (step.action === 'read' && step.mode === 'exists') return { ok: true, value: false }
      return { ok: false, error: 'Element not found: ' + locator.name, missing: true }
    }
    if (step.action === 'read') {
      if (element instanceof HTMLInputElement && element.type === 'password' && step.mode !== 'exists') {
        throw new Error('Password inputs cannot be extracted')
      }
      switch (step.mode) {
        case 'exists': return { ok: true, value: true }
        case 'text': return { ok: true, value: (element instanceof HTMLElement ? element.innerText : element.textContent) ?? '' }
        case 'attribute': return { ok: true, value: element.getAttribute(step.attribute || '') }
        case 'value': return { ok: true, value: 'value' in element ? String(element.value ?? '') : element.textContent ?? '' }
        case 'checked': return { ok: true, value: element instanceof HTMLInputElement ? element.checked : element.getAttribute('aria-checked') === 'true' }
        case 'table': return { ok: true, value: readTable(element) }
      }
    }
    if (step.action === 'wait') {
      if (!element.getClientRects().length) return { ok: false, error: 'Element is not visible', missing: true }
      return { ok: true, value: true }
    }
    if (!(element instanceof HTMLElement)) throw new Error('Element is not an HTML control')
    if (!element.getClientRects().length) throw new Error('Element is not visible')
    if (step.action === 'scroll_to') {
      element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      return { ok: true, value: null }
    }
    if (step.action === 'hover') {
      element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
      const rect = element.getBoundingClientRect()
      const coords = { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }
      element.dispatchEvent(new PointerEvent('pointerover', { ...coords, bubbles: true, composed: true, pointerType: 'mouse' }))
      element.dispatchEvent(new PointerEvent('pointerenter', { ...coords, pointerType: 'mouse' }))
      element.dispatchEvent(new MouseEvent('mouseover', { ...coords, bubbles: true, composed: true }))
      element.dispatchEvent(new MouseEvent('mouseenter', coords))
      return { ok: true, value: null }
    }
    ensureEditable(element)
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    switch (step.action) {
      case 'click': element.click(); break
      case 'double_click':
        element.click()
        if (!element.isConnected) throw new Error('Element was removed after the first click')
        element.click()
        if (!element.isConnected) throw new Error('Element was removed after the second click')
        element.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, composed: true, detail: 2 }))
        break
      case 'fill': case 'clear_field': {
        const content = step.action === 'clear_field' ? '' : display(value)
        element.focus()
        if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) setNativeValue(element, content)
        else if (element.isContentEditable) {
          element.textContent = content
          inputEvents(element)
        } else throw new Error('Selected element is not an editable field')
        break
      }
      case 'select': {
        if (!(element instanceof HTMLSelectElement)) throw new Error('Select requires a native dropdown; use click steps for custom menus')
        const requested = display(value)
        const option = Array.from(element.options).find(item => item.value === requested || item.text.trim() === requested)
        if (!option || option.disabled) throw new Error('Dropdown option not available: ' + requested)
        setNativeValue(element, option.value)
        break
      }
      case 'check': {
        if (!(element instanceof HTMLInputElement) || !['checkbox', 'radio'].includes(element.type)) throw new Error('Select a native checkbox or radio')
        if (typeof value !== 'boolean') throw new Error('Check requires a boolean value')
        if (element.checked !== value) {
          if (element.type === 'radio' && !value) throw new Error('A radio button cannot be unchecked directly')
          element.click()
          if (element.checked !== value) throw new Error('Checkbox state did not change')
        }
        break
      }
      case 'press': {
        if (typeof value !== 'string') throw new Error('Press key requires a key name')
        pressKey(element, value)
        break
      }
    }
    return { ok: true, value: null }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
