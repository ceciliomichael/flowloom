export type DataValue = null | boolean | number | string | DataValue[] | { [key: string]: DataValue }
export type Variables = Record<string, DataValue>
export type Value = string | number | boolean | null

export type Comparison = 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'starts_with' | 'ends_with' | 'greater' | 'less' | 'empty' | 'not_empty'
export type Condition = string | {
  source: 'value' | 'url' | 'domain'
  left?: Value
  operator: Comparison
  right?: Value
} | { source: 'element'; target: string; operator: 'exists' | 'missing' }

export interface LocatorCandidate {
  kind: 'css' | 'text'
  value: string
}

export interface Locator {
  id: string
  name: string
  origin: string
  frameUrl: string
  topFrame: boolean
  tag: string
  role: string
  label: string
  candidates: LocatorCandidate[]
}

export type ReadMode = 'text' | 'value' | 'attribute' | 'checked' | 'exists' | 'table'
export type Interaction =
  | { action: 'click' | 'double_click' | 'hover' | 'scroll_to' | 'clear_field'; target: string }
  | { action: 'fill' | 'select' | 'check' | 'press'; target: string; value: Value }
  | { action: 'read'; target: string; mode: ReadMode; into: string; attribute?: string }
  | { action: 'wait'; target: string; timeout: number }

export type Step = Interaction
  | { action: 'navigate'; url: Value }
  | { action: 'get_url'; into: string }
  | { action: 'refresh' | 'go_back' | 'go_forward' }
  | { action: 'press_focused' | 'type_text'; value: Value }
  | { action: 'scroll_page'; pixels: number }
  | { action: 'delay'; milliseconds: number }
  | { action: 'wait_url'; condition: Condition; timeout: number }
  | { action: 'repeat'; times: number; item: string; body: Step[] }
  | { action: 'while'; condition: Condition; limit: number; body: Step[] }
  | { action: 'break' | 'continue' | 'stop' }
  | { action: 'label'; name: string }
  | { action: 'goto'; label: string }
  | { action: 'comment'; text: string }
  | { action: 'append_variable'; into: string; value: Value }
  | { action: 'compare'; condition: Condition; into: string }
  | { action: 'set'; into: string; value: Value }
  | { action: 'script'; code: string; into?: string }
  | { action: 'if'; condition: Condition; then: Step[]; else: Step[] }
  | { action: 'foreach'; item: string; source: string; body: Step[] }
  | { action: 'import'; dataset: string; into: string }
  | { action: 'export'; value: Value; filename: string; format: 'xlsx' | 'csv' }
  | { action: 'open_workbook'; dataset: string; workbook: string }
  | { action: 'select_sheet'; workbook: string; sheet: string }
  | { action: 'read_cell'; workbook: string; column: Value; row: Value; into: string }
  | { action: 'read_range'; workbook: string; range: Value; into: string }
  | { action: 'read_column'; workbook: string; column: Value; start: Value; end: Value; into: string }
  | { action: 'foreach_row'; workbook: string; start: Value; end: Value; item: string; body: Step[] }
  | { action: 'find_row'; workbook: string; column: Value; value: Value; start: Value; into: string }
  | { action: 'write_cell'; workbook: string; column: Value; row: Value; value: Value }
  | { action: 'append_row'; workbook: string; value: Value; into?: string }
  | { action: 'export_workbook'; workbook: string; filename: string; format: 'xlsx' | 'csv' }
  | { action: 'log'; value: Value }
  | { action: 'assert'; condition: Condition }
  | { action: 'confirm'; message: Value }

export type Action = Step['action']
export interface Workflow {
  id: string
  name: string
  steps: Step[]
}

export interface Dataset {
  id: string
  name: string
  columns: string[]
  rows: Record<string, DataValue>[]
  /** Imported original snapshot; structured-cloned into IndexedDB, never sent as JSON. */
  source?: Blob
  sheets?: { name: string; rows: number; columns: number }[]
}

export interface RunLog {
  time: string
  level: 'info' | 'success' | 'error'
  message: string
}

export const actions: { value: Action; label: string; group: string }[] = [
  { value: 'navigate', label: 'Navigate', group: 'Browser' },
  { value: 'get_url', label: 'Get current URL', group: 'Browser' },
  { value: 'refresh', label: 'Refresh page', group: 'Browser' },
  { value: 'go_back', label: 'Go back', group: 'Browser' },
  { value: 'go_forward', label: 'Go forward', group: 'Browser' },
  { value: 'click', label: 'Click', group: 'Mouse' },
  { value: 'double_click', label: 'Double click', group: 'Mouse' },
  { value: 'hover', label: 'Hover element', group: 'Mouse' },
  { value: 'scroll_to', label: 'Scroll to element', group: 'Mouse' },
  { value: 'scroll_page', label: 'Scroll page', group: 'Mouse' },
  { value: 'fill', label: 'Fill field', group: 'Form controls' },
  { value: 'clear_field', label: 'Clear field', group: 'Form controls' },
  { value: 'select', label: 'Select option', group: 'Form controls' },
  { value: 'check', label: 'Set checkbox', group: 'Form controls' },
  { value: 'press', label: 'Press key', group: 'Keyboard' },
  { value: 'press_focused', label: 'Press key (current focus)', group: 'Keyboard' },
  { value: 'type_text', label: 'Type text (current focus)', group: 'Keyboard' },
  { value: 'read', label: 'Read element', group: 'Extraction' },
  { value: 'wait', label: 'Wait for element', group: 'Timing' },
  { value: 'delay', label: 'Delay', group: 'Timing' },
  { value: 'wait_url', label: 'Wait for URL', group: 'Timing' },
  { value: 'import', label: 'Load dataset', group: 'Data' },
  { value: 'export', label: 'Export data', group: 'Data' },
  { value: 'open_workbook', label: 'Open workbook', group: 'Spreadsheet' },
  { value: 'select_sheet', label: 'Select worksheet', group: 'Spreadsheet' },
  { value: 'read_cell', label: 'Read cell', group: 'Spreadsheet' },
  { value: 'read_range', label: 'Read range', group: 'Spreadsheet' },
  { value: 'read_column', label: 'Read column', group: 'Spreadsheet' },
  { value: 'foreach_row', label: 'For each row', group: 'Loops' },
  { value: 'find_row', label: 'Find row', group: 'Spreadsheet' },
  { value: 'write_cell', label: 'Write cell', group: 'Spreadsheet' },
  { value: 'append_row', label: 'Append row', group: 'Spreadsheet' },
  { value: 'export_workbook', label: 'Export workbook', group: 'Spreadsheet' },
  { value: 'set', label: 'Set variable', group: 'Variables' },
  { value: 'append_variable', label: 'Append to list', group: 'Variables' },
  { value: 'compare', label: 'Compare values', group: 'Variables' },
  { value: 'if', label: 'If', group: 'Conditions' },
  { value: 'foreach', label: 'For each', group: 'Loops' },
  { value: 'repeat', label: 'Repeat N times', group: 'Loops' },
  { value: 'while', label: 'While condition', group: 'Loops' },
  { value: 'break', label: 'Break loop', group: 'Control' },
  { value: 'continue', label: 'Next iteration', group: 'Control' },
  { value: 'stop', label: 'End workflow', group: 'Control' },
  { value: 'label', label: 'Label', group: 'Control' },
  { value: 'goto', label: 'Go to label', group: 'Control' },
  { value: 'comment', label: 'Comment', group: 'Control' },
  { value: 'script', label: 'Custom script', group: 'Advanced' },
  { value: 'log', label: 'Log value', group: 'Control' },
  { value: 'assert', label: 'Assert condition', group: 'Conditions' },
  { value: 'confirm', label: 'Confirm action', group: 'Control' },
]

export function newStep(action: Action, target = ''): Step {
  switch (action) {
    case 'navigate': return { action, url: '' }
    case 'get_url': return { action, into: 'currentUrl' }
    case 'refresh': case 'go_back': case 'go_forward': case 'break': case 'continue': case 'stop': return { action }
    case 'label': return { action, name: 'New label' }
    case 'goto': return { action, label: '' }
    case 'comment': return { action, text: '' }
    case 'press_focused': return { action, value: 'Enter' }
    case 'type_text': return { action, value: '' }
    case 'scroll_page': return { action, pixels: 500 }
    case 'delay': return { action, milliseconds: 1000 }
    case 'wait_url': return { action, condition: { source: 'url', operator: 'equals', right: '' }, timeout: 15000 }
    case 'repeat': return { action, times: 3, item: 'iteration', body: [] }
    case 'while': return { action, condition: { source: 'value', left: false, operator: 'equals', right: true }, limit: 100, body: [] }
    case 'append_variable': return { action, into: 'results', value: '' }
    case 'compare': return { action, condition: { source: 'value', left: '', operator: 'equals', right: '' }, into: 'matched' }
    case 'click': case 'double_click': case 'hover': case 'scroll_to': case 'clear_field': return { action, target }
    case 'fill': case 'select': case 'press': return { action, target, value: '' }
    case 'check': return { action, target, value: true }
    case 'read': return { action, target, mode: 'text', into: 'result' }
    case 'wait': return { action, target, timeout: 10000 }
    case 'set': return { action, into: 'result', value: '' }
    case 'script': return { action, code: 'return lower(trim(value))', into: 'result' }
    case 'if': return { action, condition: { source: 'domain', operator: 'equals', right: '' }, then: [], else: [] }
    case 'foreach': return { action, item: 'item', source: 'rows', body: [] }
    case 'import': return { action, dataset: '', into: 'rows' }
    case 'export': return { action, value: '=rows', filename: 'results.xlsx', format: 'xlsx' }
    case 'open_workbook': return { action, dataset: '', workbook: 'book' }
    case 'select_sheet': return { action, workbook: 'book', sheet: '' }
    case 'read_cell': return { action, workbook: 'book', column: 'A', row: 2, into: 'cellValue' }
    case 'read_range': return { action, workbook: 'book', range: 'A1:B2', into: 'cells' }
    case 'read_column': return { action, workbook: 'book', column: 'A', start: 2, end: null, into: 'values' }
    case 'foreach_row': return { action, workbook: 'book', start: 2, end: null, item: 'rowNumber', body: [] }
    case 'find_row': return { action, workbook: 'book', column: 'A', value: '', start: 2, into: 'foundRow' }
    case 'write_cell': return { action, workbook: 'book', column: 'A', row: '=rowNumber', value: '' }
    case 'append_row': return { action, workbook: 'book', value: '=[]' }
    case 'export_workbook': return { action, workbook: 'book', filename: 'Results.xlsx', format: 'xlsx' }
    case 'log': return { action, value: '' }
    case 'assert': return { action, condition: { source: 'value', left: true, operator: 'equals', right: true } }
    case 'confirm': return { action, message: 'Continue with the next actions?' }
  }
}

export function isInteraction(step: Step): step is Interaction {
  return 'target' in step
}

export function newWorkflow(): Workflow {
  return { id: crypto.randomUUID(), name: 'Untitled workflow', steps: [] }
}
