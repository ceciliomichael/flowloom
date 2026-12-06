import { parseDocument, stringify } from 'yaml'
import { actions, type Action, type Comparison, type Condition, type Step, type Value, type Workflow } from './types'

const fields: Record<Action, string[]> = {
  navigate: ['url'], get_url: ['into'], click: ['target'], fill: ['target', 'value'],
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
  refresh: [], go_back: [], go_forward: [], press_focused: ['value'],
  delay: ['milliseconds'], wait_url: ['condition', 'timeout'],
  repeat: ['times', 'item', 'body'], while: ['condition', 'limit', 'body'],
  break: [], continue: [], stop: [], append_variable: ['into', 'value'], compare: ['condition', 'into'],
  label: ['name'], goto: ['label'], comment: ['text'],
  double_click: ['target'], hover: ['target'], scroll_to: ['target'], clear_field: ['target'],
  type_text: ['value'], scroll_page: ['pixels'],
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

export function validateCondition(input: unknown): Condition {
  if (typeof input === 'string') return input
  const entry = object(input, 'Condition')
  const source = text(entry.source, 'Condition source')
  const operator = text(entry.operator, 'Condition operator')
  const allowed = source === 'element' ? ['source', 'operator', 'target']
    : source === 'value' ? ['source', 'operator', 'left', 'right'] : ['source', 'operator', 'right']
  for (const key of Object.keys(entry)) if (!allowed.includes(key)) throw new Error('Unknown condition field: ' + key)
  if (source === 'element') {
    if (operator !== 'exists' && operator !== 'missing') throw new Error('Invalid element condition operator')
    return { source, operator, target: text(entry.target, 'Condition target') }
  }
  if (source !== 'value' && source !== 'url' && source !== 'domain') throw new Error('Invalid condition source')
  if (!['equals', 'not_equals', 'contains', 'not_contains', 'starts_with', 'ends_with', 'greater', 'less', 'empty', 'not_empty'].includes(operator)) throw new Error('Invalid condition operator')
  return { source, operator: operator as Comparison,
    ...(source === 'value' ? { left: scalar(entry.left, 'Condition left') } : {}),
    ...(['empty', 'not_empty'].includes(operator) ? {} : { right: scalar(entry.right, 'Condition right') }) }
}

function boundedInteger(input: unknown, name: string, max: number, min = 0): number {
  if (typeof input !== 'number' || !Number.isInteger(input) || input < min || input > max) throw new Error(name + ' must be an integer from ' + min + ' to ' + max)
  return input
}

export function validateSteps(input: unknown, depth = 0, budget = { count: 0 }, loopDepth = 0): Step[] {
  if (!Array.isArray(input)) throw new Error('Steps must be an array')
  if (depth > 20) throw new Error('Workflow nesting exceeds 20 levels')
  const steps: Step[] = input.map((entry, index) => {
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
    const nested = (key: string) => validateSteps(step[key] ?? [], depth + 1, budget, loopDepth + (key === 'body' ? 1 : 0))
    switch (action) {
      case 'navigate': return { action, url: val('url') }
      case 'get_url': return { action, into: variable('into') }
      case 'refresh': case 'go_back': case 'go_forward': case 'stop': return { action }
      case 'label': {
        const name = str('name').trim()
        if (!name || name.length > 120) throw new Error('Label name must contain 1 to 120 characters')
        return { action, name }
      }
      case 'goto': return { action, label: str('label').trim() }
      case 'comment': return { action, text: str('text') }
      case 'break': case 'continue':
        if (!loopDepth) throw new Error(action + ' must be inside a loop')
        return { action }
      case 'press_focused': case 'type_text': return { action, value: val('value') }
      case 'scroll_page': return { action, pixels: boundedInteger(step.pixels, 'Scroll pixels', 100000, -100000) }
      case 'delay': return { action, milliseconds: boundedInteger(step.milliseconds, 'Delay', 120000) }
      case 'wait_url': {
        const condition = validateCondition(step.condition)
        if (typeof condition === 'string' || !['url', 'domain'].includes(condition.source)) throw new Error('Wait for URL requires a URL or domain condition')
        return { action, condition, timeout: boundedInteger(step.timeout, 'Timeout', 120000) }
      }
      case 'repeat': return { action, times: boundedInteger(step.times, 'Repeat count', 10000), item: variable('item'), body: nested('body') }
      case 'while': return { action, condition: validateCondition(step.condition), limit: boundedInteger(step.limit, 'Loop limit', 10000, 1), body: nested('body') }
      case 'append_variable': return { action, into: variable('into'), value: val('value') }
      case 'compare': return { action, condition: validateCondition(step.condition), into: variable('into') }
      case 'click': case 'double_click': case 'hover': case 'scroll_to': case 'clear_field': return { action, target: target() }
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
      case 'if': return { action, condition: validateCondition(step.condition), then: nested('then'), else: nested('else') }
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
      case 'assert': return { action, condition: validateCondition(step.condition) }
      case 'confirm': return { action, message: val('message') }
    }
  })
  const labels = new Set<string>()
  for (const step of steps) {
    if (step.action !== 'label') continue
    if (labels.has(step.name)) throw new Error('Duplicate label in the same action list: ' + step.name)
    labels.add(step.name)
  }
  for (const step of steps) {
    if (step.action === 'goto' && !labels.has(step.label)) {
      throw new Error('Go to label must reference a label in the same action list: ' + (step.label || '(not selected)'))
    }
  }
  return steps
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
