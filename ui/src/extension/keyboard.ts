interface Key {
  key: string
  code: string
  keyCode: number
}

const namedKeys = new Map<string, Key>([
  ['Enter', 13], ['Tab', 9], ['Escape', 27], ['Backspace', 8],
  ['Delete', 46], ['Insert', 45], ['Home', 36], ['End', 35],
  ['PageUp', 33], ['PageDown', 34], ['ArrowLeft', 37],
  ['ArrowUp', 38], ['ArrowRight', 39], ['ArrowDown', 40], ['Space', 32],
].map(([name, code]) => {
  const key = String(name)
  return [key.toLowerCase(), { key: key === 'Space' ? ' ' : key, code: key, keyCode: Number(code) }]
}))

function parseKey(value: string) {
  const parts = value === ' ' ? ['Space'] : value.trim().split('+').map(part => part.trim())
  const last = parts.pop() || ''
  const modifiers = parts.map(part => {
    const name = part.toLowerCase()
    if (name === 'ctrl') return 'control'
    if (name === 'cmd') return 'meta'
    if (!['control', 'meta', 'shift', 'alt'].includes(name)) {
      throw new Error('Unsupported keyboard modifier: ' + part)
    }
    return name
  })
  const flags = {
    ctrlKey: modifiers.includes('control'),
    metaKey: modifiers.includes('meta'),
    shiftKey: modifiers.includes('shift'),
    altKey: modifiers.includes('alt'),
  }
  let key = namedKeys.get(last.toLowerCase())
  if (!key && /^[a-z]$/i.test(last)) {
    const upper = last.toUpperCase()
    key = { key: flags.shiftKey ? upper : last, code: 'Key' + upper, keyCode: upper.charCodeAt(0) }
  }
  if (!key && /^[0-9]$/.test(last) && !flags.shiftKey) {
    key = { key: last, code: 'Digit' + last, keyCode: last.charCodeAt(0) }
  }
  if (!key) throw new Error('Unsupported key: ' + value)
  return { ...key, ...flags }
}

type ParsedKey = ReturnType<typeof parseKey>
type TextField = HTMLInputElement | HTMLTextAreaElement

function dispatch(element: Element, type: string, key: ParsedKey) {
  const event = new KeyboardEvent(type, { ...key, bubbles: true, composed: true, cancelable: true })
  // Legacy form handlers may inspect which/keyCode instead of key.
  for (const property of ['keyCode', 'which'] as const) {
    if (event[property] !== key.keyCode) Object.defineProperty(event, property, { value: key.keyCode })
  }
  return element.dispatchEvent(event)
}

function activeElement(element: Element): Element | null {
  const root = element.getRootNode() as Document | ShadowRoot
  return root.activeElement
}

function textField(element: HTMLElement): TextField | null {
  if (element instanceof HTMLTextAreaElement) return element
  if (element instanceof HTMLInputElement && ['text', 'search', 'url', 'tel'].includes(element.type)) return element
  return null
}

function focusable(element: HTMLElement) {
  return element.tabIndex >= 0 && !element.matches(':disabled') &&
    !element.closest('[inert], [hidden]') &&
    element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible'
}

function moveFocus(element: HTMLElement, reverse: boolean) {
  const root = element.getRootNode() as Document | ShadowRoot
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(
    'a[href], area[href], input:not([type=hidden]), button, select, textarea, [tabindex], [contenteditable=true], summary, iframe',
  )).filter(focusable)
  // A named radio group contributes one sequential focus stop.
  const ordered = candidates.filter(candidate => {
    if (!(candidate instanceof HTMLInputElement) || candidate.type !== 'radio' || !candidate.name) return true
    const group = candidates.filter(item => item instanceof HTMLInputElement && item.type === 'radio' &&
      item.name === candidate.name && item.form === candidate.form) as HTMLInputElement[]
    return candidate === (group.find(item => item.checked) ?? group[reverse ? group.length - 1 : 0])
  }).sort((a, b) => (a.tabIndex || Infinity) - (b.tabIndex || Infinity))
  const index = ordered.indexOf(element)
  const next = ordered[index < 0 ? (reverse ? ordered.length - 1 : 0) : index + (reverse ? -1 : 1)]
  if (!next) throw new Error('No next focusable element in this document or shadow root')
  if (next instanceof HTMLIFrameElement) throw new Error('Tab across frames is not supported; capture the next field directly')
  next.focus()
  if (activeElement(next) !== next) throw new Error('Unable to move focus')
}

function replaceText(field: TextField, start: number, end: number, text: string, inputType: string) {
  if (field.readOnly) throw new Error('Element is read-only')
  if (text && field.maxLength >= 0 && field.value.length - (end - start) + text.length > field.maxLength) return
  const data = text || null
  if (!field.dispatchEvent(new InputEvent('beforeinput', {
    inputType, data, bubbles: true, composed: true, cancelable: true,
  }))) return
  if (start === end && !text) return
  field.setRangeText(text, start, end, 'end')
  field.dispatchEvent(new InputEvent('input', { inputType, data, bubbles: true, composed: true }))
}

function previousCharacter(value: string, index: number) {
  return index - (Array.from(value.slice(0, index)).at(-1)?.length ?? 0)
}

function nextCharacter(value: string, index: number) {
  return index + (Array.from(value.slice(index))[0]?.length ?? 0)
}

function editText(field: TextField, key: ParsedKey): boolean {
  const start = field.selectionStart
  const end = field.selectionEnd
  if (start === null || end === null) return false
  const shortcut = key.ctrlKey || key.metaKey
  if (shortcut && !key.altKey && key.key.toLowerCase() === 'a') {
    field.select()
    return true
  }
  if (shortcut || key.altKey) return false
  if (key.key === 'Backspace' || key.key === 'Delete') {
    const from = key.key === 'Backspace' && start === end ? previousCharacter(field.value, start) : start
    const to = key.key === 'Delete' && start === end ? nextCharacter(field.value, end) : end
    replaceText(field, from, to, '', key.key === 'Backspace' ? 'deleteContentBackward' : 'deleteContentForward')
    return true
  }
  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key.key)) {
    const backward = key.key === 'ArrowLeft' || key.key === 'Home'
    const focus = field.selectionDirection === 'backward' ? start : end
    const anchor = field.selectionDirection === 'backward' ? end : start
    let position: number
    if (key.key === 'Home') position = 0
    else if (key.key === 'End') position = field.value.length
    else if (!key.shiftKey && start !== end) position = backward ? start : end
    else position = backward ? previousCharacter(field.value, focus) : nextCharacter(field.value, focus)
    if (key.shiftKey) field.setSelectionRange(Math.min(anchor, position), Math.max(anchor, position), position < anchor ? 'backward' : 'forward')
    else field.setSelectionRange(position, position)
    return true
  }
  if (key.key === 'Enter' && field instanceof HTMLTextAreaElement) {
    replaceText(field, start, end, '\n', 'insertLineBreak')
    return true
  }
  if (key.key.length === 1) {
    replaceText(field, start, end, key.key, 'insertText')
    return true
  }
  return false
}

function enter(element: HTMLElement) {
  if (element instanceof HTMLButtonElement || element instanceof HTMLAnchorElement && element.hasAttribute('href') ||
      element instanceof HTMLInputElement && ['button', 'submit', 'reset', 'image'].includes(element.type)) {
    element.click()
    return
  }
  if (!(element instanceof HTMLInputElement) || !['text', 'search', 'url', 'tel', 'email', 'number', 'date', 'month', 'week', 'time', 'datetime-local'].includes(element.type)) return
  const form = element.form
  if (!form) return
  const controls = Array.from((form.getRootNode() as Document | ShadowRoot).querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button'))
    .filter(control => control.form === form)
  const submitter = controls.find(control => control.type === 'submit' || control instanceof HTMLInputElement && control.type === 'image')
  if (submitter) {
    if (!submitter.matches(':disabled')) submitter.click()
    return
  }
  const blocking = controls.filter(control => control instanceof HTMLInputElement &&
    ['text', 'search', 'url', 'tel', 'email', 'password', 'number', 'date', 'month', 'week', 'time', 'datetime-local'].includes(control.type))
  if (blocking.length <= 1) HTMLFormElement.prototype.requestSubmit.call(form)
}

function selectOption(element: HTMLSelectElement, key: ParsedKey) {
  if (element.multiple || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key.key)) return
  const options = Array.from(element.options)
  const backward = key.key === 'ArrowUp' || key.key === 'End'
  let index = key.key === 'Home' ? -1 : key.key === 'End' ? options.length : element.selectedIndex
  for (index += backward ? -1 : 1; index >= 0 && index < options.length; index += backward ? -1 : 1) {
    const option = options[index]
    if (option.disabled || option.closest('optgroup[disabled]')) continue
    if (element.selectedIndex !== index) {
      element.selectedIndex = index
      element.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
      element.dispatchEvent(new Event('change', { bubbles: true }))
    }
    return
  }
}

function defaultAction(element: HTMLElement, key: ParsedKey) {
  if (key.key === 'Tab' && !key.ctrlKey && !key.metaKey && !key.altKey) {
    moveFocus(element, key.shiftKey)
    return
  }
  const field = textField(element)
  if (field && editText(field, key)) return
  if (key.ctrlKey || key.metaKey || key.altKey) return
  if (key.key === 'Enter') {
    enter(element)
  } else if (key.key === ' ' && (element instanceof HTMLButtonElement ||
      element instanceof HTMLInputElement && ['button', 'submit', 'reset', 'checkbox', 'radio'].includes(element.type))) {
    element.click()
  } else if (element instanceof HTMLSelectElement) {
    selectOption(element, key)
  }
}

export function typeText(element: HTMLElement, value: string) {
  const field = textField(element)
  if (!field || field.selectionStart === null || field.selectionEnd === null) throw new Error('Type text requires a focused text input or textarea; use Fill field for other controls')
  replaceText(field, field.selectionStart, field.selectionEnd, value, 'insertText')
}

export function pressKey(element: HTMLElement, value: string) {
  const key = parseKey(value)
  element.focus()
  if (activeElement(element) !== element) throw new Error('Unable to focus the captured element for keyboard input')
  const form = element instanceof HTMLInputElement || element instanceof HTMLButtonElement || element instanceof HTMLTextAreaElement ? element.form : null
  let submitted = false
  const markSubmitted = () => { submitted = true }
  form?.addEventListener('submit', markSubmitted, true)
  try {
    const before = textField(element)
    const snapshot = before ? [before.value, before.selectionStart, before.selectionEnd] : null
    const allowed = dispatch(element, 'keydown', key)
    const printable = key.key.length === 1 || key.key === 'Enter'
    const pressAllowed = !allowed || !printable || key.ctrlKey || key.metaKey || key.altKey
      ? allowed : dispatch(element, 'keypress', key)
    const changed = before && snapshot && (before.value !== snapshot[0] ||
      before.selectionStart !== snapshot[1] || before.selectionEnd !== snapshot[2])
    if (allowed && pressAllowed && !submitted && !changed && element.isConnected && activeElement(element) === element) {
      defaultAction(element, key)
    }
  } finally {
    form?.removeEventListener('submit', markSubmitted, true)
    dispatch(activeElement(element) ?? element, 'keyup', key)
  }
}
