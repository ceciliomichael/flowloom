export type DataValue = null | boolean | number | string | DataValue[] | { [key: string]: DataValue }
export type Variables = Record<string, DataValue>
export type Value = string | number | boolean | null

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
  | { action: 'click'; target: string }
  | { action: 'fill' | 'select' | 'check' | 'press'; target: string; value: Value }
  | { action: 'read'; target: string; mode: ReadMode; into: string; attribute?: string }
  | { action: 'wait'; target: string; timeout: number }

export type Step = Interaction
  | { action: 'navigate'; url: Value }
  | { action: 'set'; into: string; value: Value }
  | { action: 'script'; code: string; into?: string }
  | { action: 'if'; condition: string; then: Step[]; else: Step[] }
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
  | { action: 'assert'; condition: string }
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
  { value: 'click', label: 'Click', group: 'Interaction' },
  { value: 'fill', label: 'Fill field', group: 'Interaction' },
  { value: 'select', label: 'Select option', group: 'Interaction' },
  { value: 'check', label: 'Set checkbox', group: 'Interaction' },
  { value: 'press', label: 'Press key', group: 'Interaction' },
  { value: 'read', label: 'Read element', group: 'Extraction' },
  { value: 'wait', label: 'Wait for element', group: 'Browser' },
  { value: 'import', label: 'Load dataset', group: 'Data' },
  { value: 'export', label: 'Export data', group: 'Data' },
  { value: 'open_workbook', label: 'Open workbook', group: 'Spreadsheet' },
  { value: 'select_sheet', label: 'Select worksheet', group: 'Spreadsheet' },
  { value: 'read_cell', label: 'Read cell', group: 'Spreadsheet' },
  { value: 'read_range', label: 'Read range', group: 'Spreadsheet' },
  { value: 'read_column', label: 'Read column', group: 'Spreadsheet' },
  { value: 'foreach_row', label: 'For each row', group: 'Spreadsheet' },
  { value: 'find_row', label: 'Find row', group: 'Spreadsheet' },
  { value: 'write_cell', label: 'Write cell', group: 'Spreadsheet' },
  { value: 'append_row', label: 'Append row', group: 'Spreadsheet' },
  { value: 'export_workbook', label: 'Export workbook', group: 'Spreadsheet' },
  { value: 'set', label: 'Set variable', group: 'Logic' },
  { value: 'if', label: 'If / else', group: 'Logic' },
  { value: 'foreach', label: 'For each', group: 'Logic' },
  { value: 'script', label: 'Custom script', group: 'Logic' },
  { value: 'log', label: 'Log value', group: 'Control' },
  { value: 'assert', label: 'Assert condition', group: 'Control' },
  { value: 'confirm', label: 'Confirm action', group: 'Control' },
]

export function newStep(action: Action, target = ''): Step {
  switch (action) {
    case 'navigate': return { action, url: '' }
    case 'click': return { action, target }
    case 'fill': case 'select': case 'press': return { action, target, value: '' }
    case 'check': return { action, target, value: true }
    case 'read': return { action, target, mode: 'text', into: 'result' }
    case 'wait': return { action, target, timeout: 10000 }
    case 'set': return { action, into: 'result', value: '' }
    case 'script': return { action, code: 'return lower(trim(value))', into: 'result' }
    case 'if': return { action, condition: 'true', then: [], else: [] }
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
    case 'assert': return { action, condition: 'true' }
    case 'confirm': return { action, message: 'Continue with the next actions?' }
  }
}

export function isInteraction(step: Step): step is Interaction {
  return 'target' in step
}

export function newWorkflow(): Workflow {
  return { id: crypto.randomUUID(), name: 'Untitled workflow', steps: [] }
}
