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
