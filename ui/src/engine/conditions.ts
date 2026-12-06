import { display } from './expressions'
import type { Comparison, Condition, DataValue, Value } from './types'

export function compareValues(left: DataValue, operator: Comparison, right: DataValue = null): boolean {
  const empty = left === null || left === '' || Array.isArray(left) && left.length === 0
  switch (operator) {
    case 'equals': return left === right
    case 'not_equals': return left !== right
    case 'empty': return empty
    case 'not_empty': return !empty
    case 'contains': return Array.isArray(left) ? left.includes(right) : display(left).includes(display(right))
    case 'not_contains': return Array.isArray(left) ? !left.includes(right) : !display(left).includes(display(right))
    case 'starts_with': return display(left).startsWith(display(right))
    case 'ends_with': return display(left).endsWith(display(right))
    case 'greater': case 'less': {
      const a = Number(left), b = Number(right)
      if (left == null || right == null || left === '' || right === '' || !Number.isFinite(a) || !Number.isFinite(b)) return false
      return operator === 'greater' ? a > b : a < b
    }
  }
}

export function conditionNeedsBrowser(condition: Condition): boolean {
  return typeof condition !== 'string' && condition.source !== 'value'
}

export function conditionSummary(condition: Condition): string {
  if (typeof condition === 'string') return condition
  if (condition.source === 'element') return 'Element ' + condition.target + ' ' + condition.operator
  return (condition.source === 'domain' ? 'Website domain' : condition.source === 'url' ? 'Current URL' : display(condition.left ?? null))
    + ' ' + condition.operator.replaceAll('_', ' ') + ('right' in condition ? ' ' + display(condition.right ?? null) : '')
}

export async function evaluateCondition(condition: Condition, context: {
  expression: (source: string) => DataValue
  value: (input: Value) => DataValue
  url: () => Promise<string>
  exists: (target: string) => Promise<boolean>
}): Promise<boolean> {
  if (typeof condition === 'string') return Boolean(context.expression(condition))
  if (condition.source === 'element') {
    const exists = await context.exists(condition.target)
    return condition.operator === 'exists' ? exists : !exists
  }
  const left = condition.source === 'value' ? context.value(condition.left ?? null)
    : condition.source === 'domain' ? new URL(await context.url()).hostname.toLowerCase() : await context.url()
  const right = context.value(condition.right ?? null)
  return compareValues(left, condition.operator, condition.source === 'domain' && typeof right === 'string' ? right.toLowerCase().trim() : right)
}

export function abortableDelay(milliseconds: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, milliseconds)
    signal.addEventListener('abort', abort, { once: true })
  })
}
