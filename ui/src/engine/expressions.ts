import jsep from 'jsep'
import type { DataValue, Value, Variables } from './types'
import { variableName } from './parser'

const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor'])

export function display(value: DataValue): string {
  if (value === null) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function own(value: DataValue, key: string): DataValue {
  if (unsafeKeys.has(key)) throw new Error('Forbidden property: ' + key)
  if (value === null || typeof value !== 'object' && typeof value !== 'string') return null
  if (!Object.hasOwn(Object(value), key)) return null
  return (value as Record<string, DataValue>)[key] ?? null
}

function array(value: DataValue): DataValue[] {
  if (!Array.isArray(value)) throw new Error('Expected an array')
  return value
}

function number(value: DataValue): number {
  const result = Number(value)
  if (!Number.isFinite(result)) throw new Error('Expected a finite number')
  return result
}

const functions: Record<string, (args: DataValue[]) => DataValue> = {
  trim: ([v]) => display(v ?? null).trim(),
  lower: ([v]) => display(v ?? null).toLowerCase(),
  upper: ([v]) => display(v ?? null).toUpperCase(),
  text: ([v]) => display(v ?? null),
  number: ([v]) => number(v ?? null),
  len: ([v]) => typeof v === 'string' || Array.isArray(v) ? v.length : 0,
  contains: ([v, item]) => Array.isArray(v) ? v.includes(item) : display(v ?? null).includes(display(item ?? null)),
  startsWith: ([v, item]) => display(v ?? null).startsWith(display(item ?? null)),
  endsWith: ([v, item]) => display(v ?? null).endsWith(display(item ?? null)),
  split: ([v, separator]) => display(v ?? null).split(display(separator ?? null)),
  join: ([v, separator]) => array(v).map(display).join(display(separator ?? ', ')),
  replace: ([v, from, to]) => display(v ?? null).replaceAll(display(from ?? null), display(to ?? null)),
  column: ([rows, key]) => array(rows).map(row => own(row, display(key))),
  append: ([values, value]) => [...array(values), value ?? null],
  unique: ([values]) => [...new Set(array(values))],
  first: ([values]) => array(values)[0] ?? null,
  get: ([value, key]) => own(value, display(key)),
  record: (args) => {
    if (args.length % 2) throw new Error('record() requires alternating key and value arguments')
    const result: Record<string, DataValue> = Object.create(null)
    for (let i = 0; i < args.length; i += 2) {
      const key = display(args[i])
      if (unsafeKeys.has(key)) throw new Error('Forbidden property: ' + key)
      result[key] = args[i + 1]
    }
    return result
  },
}

type Ast = jsep.Expression
export type ExpressionFunctions = Record<string, (args: DataValue[]) => DataValue>
function evaluate(node: Ast, variables: Variables, extra: ExpressionFunctions, depth = 0): DataValue {
  if (depth > 80) throw new Error('Expression too deeply nested')
  const visit = (child: unknown) => evaluate(child as Ast, variables, extra, depth + 1)
  switch (node.type) {
    case 'Literal': {
      const value = node.value
      if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value
      throw new Error('Unsupported literal')
    }
    case 'Identifier': {
      const name = String(node.name)
      if (unsafeKeys.has(name) || !Object.hasOwn(variables, name)) throw new Error('Unknown variable: ' + name)
      return variables[name]
    }
    case 'ArrayExpression': return (node.elements as Ast[]).map(visit)
    case 'MemberExpression': {
      const key = node.computed ? display(visit(node.property)) : String((node.property as Ast).name)
      return own(visit(node.object), key)
    }
    case 'CallExpression': {
      const callee = node.callee as Ast
      const name = String(callee.name)
      if (callee.type !== 'Identifier' || unsafeKeys.has(name)) throw new Error('Only built-in function calls are allowed')
      const fn = Object.hasOwn(functions, name) ? functions[name] : Object.hasOwn(extra, name) ? extra[name] : undefined
      if (!fn) throw new Error('Only built-in function calls are allowed')
      return fn((node.arguments as Ast[]).map(visit))
    }
    case 'ConditionalExpression': return visit(node.test) ? visit(node.consequent) : visit(node.alternate)
    case 'UnaryExpression': {
      const v = visit(node.argument)
      switch (node.operator) {
        case '!': return !v
        case '-': return -number(v)
        case '+': return number(v)
        default: throw new Error('Unsupported unary operator: ' + node.operator)
      }
    }
    case 'BinaryExpression': {
      const left = visit(node.left)
      if (node.operator === '&&') return left ? visit(node.right) : left
      if (node.operator === '||') return left ? left : visit(node.right)
      if (node.operator === '??') return left ?? visit(node.right)
      const right = visit(node.right)
      switch (node.operator) {
        case '==': case '===': return left === right
        case '!=': case '!==': return left !== right
        case '+': return typeof left === 'string' || typeof right === 'string' ? display(left) + display(right) : number(left) + number(right)
        case '-': return number(left) - number(right)
        case '*': return number(left) * number(right)
        case '/': {
          const divisor = number(right)
          if (!divisor) throw new Error('Division by zero')
          return number(left) / divisor
        }
        case '%': {
          const divisor = number(right)
          if (!divisor) throw new Error('Division by zero')
          return number(left) % divisor
        }
        case '<': return typeof left === 'string' && typeof right === 'string' ? left < right : number(left) < number(right)
        case '<=': return typeof left === 'string' && typeof right === 'string' ? left <= right : number(left) <= number(right)
        case '>': return typeof left === 'string' && typeof right === 'string' ? left > right : number(left) > number(right)
        case '>=': return typeof left === 'string' && typeof right === 'string' ? left >= right : number(left) >= number(right)
        default: throw new Error('Unsupported operator: ' + node.operator)
      }
    }
    default: throw new Error('Unsupported expression: ' + node.type)
  }
}

export function expression(source: string, variables: Variables, extra: ExpressionFunctions = {}): DataValue {
  if (!source.trim() || source.length > 10000) throw new Error('Expression is empty or too large')
  return evaluate(jsep(source), variables, extra)
}

export function resolveValue(value: Value, variables: Variables, extra: ExpressionFunctions = {}): DataValue {
  if (typeof value !== 'string') return value
  if (value.startsWith('==')) return value.slice(1)
  return value.startsWith('=') ? expression(value.slice(1), variables, extra) : value
}

export function runCustomScript(source: string, variables: Variables, extra: ExpressionFunctions = {}): DataValue {
  if (source.length > 20000) throw new Error('Custom script too large')
  const lines = source.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'))
  if (lines.length > 100) throw new Error('Custom script exceeds 100 statements')
  let result: DataValue = null
  for (const line of lines) {
    if (line.startsWith('return ')) return expression(line.slice(7), variables, extra)
    const assignment = /^(?:let|set)\s+([\w$]+)\s*=\s*(.+)$/.exec(line)
    if (!assignment) throw new Error('Expected let, set or return statement: ' + line)
    result = expression(assignment[2], variables, extra)
    variables[variableName(assignment[1])] = result
  }
  return result
}
