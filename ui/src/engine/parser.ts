import { parseDocument, stringify } from 'yaml'
import { actions, type Action, type Step, type Value, type Workflow } from './types'

const fields: Record<Action, string[]> = {
  navigate: ['url'], click: ['target'], fill: ['target', 'value'],
  select: ['target', 'value'], check: ['target', 'value'], press: ['target', 'value'],
  read: ['target', 'mode', 'into', 'attribute'], wait: ['target', 'timeout'],
  set: ['into', 'value'], script: ['code', 'into'], if: ['condition', 'then', 'else'],
  foreach: ['item', 'source', 'body'], import: ['dataset', 'into'],
  export: ['value', 'filename', 'format'], log: ['value'],
  assert: ['condition'], confirm: ['message'],
  open_workbook: ['dataset', 'workbook'], select_sheet: ['workbook', 'sheet'],
  read_cell: ['workbook', 'column', 'row', 'into'], read_range: ['workbook', 'range', 'into'],
  read_column: ['workbook', 'column', 'start', 'end', 'into'],
  foreach_row: ['workbook', 'start', 'end', 'item', 'body'],
  find_row: ['workbook', 'column', 'value', 'start', 'into'],
  write_cell: ['workbook', 'column', 'row', 'value'], append_row: ['workbook', 'value', 'into'],
  export_workbook: ['workbook', 'filename', 'format'],
}

function object(value: unknown, location: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(location + ' must be an object')
  }
  return value as Record<string, unknown>
}

function text(value: unknown, location: string): string {
  if (typeof value !== 'string') throw new Error(location + ' must be text')
  return value
}

function scalar(value: unknown, location: string): Value {
  if (value === null || typeof value === 'string' || typeof value === 'boolean'
      || (typeof value === 'number' && Number.isFinite(value))) return value
  throw new Error(location + ' must be a string, number, boolean or null')
}

export function variableName(value: string): string {
  if (!/^[A-Za-z_$][\w$]*$/.test(value) || ['__proto__', 'prototype', 'constructor'].includes(value)) {
    throw new Error('Invalid variable name: ' + value)
  }
  return value
}

export function validateSteps(input: unknown, depth = 0, budget = { count: 0 }): Step[] {
  if (!Array.isArray(input)) throw new Error('Steps must be an array')
  if (depth > 20) throw new Error('Workflow nesting exceeds 20 levels')
  return input.map((entry, index) => {
    if (++budget.count > 1000) throw new Error('Workflow exceeds 1,000 steps')
    const step = object(entry, 'Step ' + (index + 1))
    const action = text(step.action, 'Step action') as Action
    if (!actions.some(item => item.value === action)) throw new Error('Unknown action: ' + action)
    for (const key of Object.keys(step)) {
      if (key !== 'action' && !fields[action].includes(key)) throw new Error('Unknown ' + action + ' field: ' + key)
    }
    const str = (key: string) => text(step[key], action + '.' + key)
    const val = (key: string) => scalar(step[key], action + '.' + key)
    const variable = (key: string) => variableName(str(key))
    const target = () => str('target')
    const nested = (key: string) => validateSteps(step[key] ?? [], depth + 1, budget)
    switch (action) {
      case 'navigate': return { action, url: val('url') }
      case 'click': return { action, target: target() }
      case 'fill': case 'select': case 'check': case 'press':
        return { action, target: target(), value: val('value') }
      case 'read': {
        const mode = str('mode')
        if (mode !== 'text' && mode !== 'value' && mode !== 'attribute' && mode !== 'checked' && mode !== 'exists' && mode !== 'table') {
          throw new Error('Invalid read mode: ' + mode)
        }
        return { action, target: target(), mode, into: variable('into'),
          ...(step.attribute === undefined ? {} : { attribute: str('attribute') }) }
      }
      case 'wait': {
        const timeout = step.timeout
        if (typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout < 0 || timeout > 120000) {
          throw new Error('Wait timeout must be between 0 and 120000 milliseconds')
        }
        return { action, target: target(), timeout }
      }
      case 'set': return { action, into: variable('into'), value: val('value') }
      case 'script': return { action, code: str('code'), ...(step.into ? { into: variable('into') } : {}) }
      case 'if': return { action, condition: str('condition'), then: nested('then'), else: nested('else') }
      case 'foreach': return { action, item: variable('item'), source: str('source'), body: nested('body') }
      case 'import': return { action, dataset: str('dataset'), into: variable('into') }
      case 'open_workbook': return { action, dataset: str('dataset'), workbook: variable('workbook') }
      case 'select_sheet': return { action, workbook: variable('workbook'), sheet: str('sheet') }
      case 'read_cell': return { action, workbook: variable('workbook'), column: val('column'), row: val('row'), into: variable('into') }
      case 'read_range': return { action, workbook: variable('workbook'), range: val('range'), into: variable('into') }
      case 'read_column': return { action, workbook: variable('workbook'), column: val('column'), start: val('start'), end: val('end'), into: variable('into') }
      case 'foreach_row': return { action, workbook: variable('workbook'), start: val('start'), end: val('end'), item: variable('item'), body: nested('body') }
      case 'find_row': return { action, workbook: variable('workbook'), column: val('column'), value: val('value'), start: val('start'), into: variable('into') }
      case 'write_cell': return { action, workbook: variable('workbook'), column: val('column'), row: val('row'), value: val('value') }
      case 'append_row': return { action, workbook: variable('workbook'), value: val('value'), ...(step.into ? { into: variable('into') } : {}) }
      case 'export_workbook': {
        const format = str('format')
        if (format !== 'xlsx' && format !== 'csv') throw new Error('Invalid export format')
        return { action, workbook: variable('workbook'), filename: str('filename'), format }
      }
      case 'export': {
        const format = str('format')
        if (format !== 'xlsx' && format !== 'csv') throw new Error('Invalid export format')
        return { action, value: val('value'), filename: str('filename'), format }
      }
      case 'log': return { action, value: val('value') }
      case 'assert': return { action, condition: str('condition') }
      case 'confirm': return { action, message: val('message') }
    }
  })
}

export function parseWorkflow(source: string, id: string): Workflow {
  if (source.length > 500000) throw new Error('Script is too large')
  const doc = parseDocument(source, { uniqueKeys: true })
  if (doc.errors.length) throw new Error(doc.errors[0].message)
  const root = object(doc.toJS({ maxAliasCount: 0 }), 'Workflow')
  for (const key of Object.keys(root)) {
    if (key !== 'name' && key !== 'steps') throw new Error('Unknown workflow field: ' + key)
  }
  return { id, name: text(root.name, 'Workflow name'), steps: validateSteps(root.steps) }
}

export function serializeWorkflow(workflow: Workflow): string {
  return stringify({ name: workflow.name, steps: workflow.steps }, { lineWidth: 0 })
}
