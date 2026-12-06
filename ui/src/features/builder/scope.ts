import { createContext, useContext } from 'react'
import type { Dataset, Step } from '../../engine/types'

export interface VariableChoice {
  name: string
  kind: 'value' | 'list' | 'row' | 'rowNumber'
  columns?: string[]
}
export interface WorkbookChoice {
  alias: string
  dataset: Dataset | undefined
  sheet?: string
}
export interface BuilderScope {
  variables: VariableChoice[]
  books: WorkbookChoice[]
  datasets: Dataset[]
}
export const emptyScope: BuilderScope = { variables: [], books: [], datasets: [] }
export const ScopeContext = createContext<BuilderScope>(emptyScope)
export const useBuilderScope = () => useContext(ScopeContext)

export function addVariable(scope: BuilderScope, variable: VariableChoice): BuilderScope {
  if (!/^[A-Za-z_$][\w$]*$/.test(variable.name)) return scope
  return { ...scope, variables: [...scope.variables.filter(item => item.name !== variable.name), variable] }
}

function output(scope: BuilderScope, step: Step): BuilderScope {
  if (step.action === 'open_workbook') {
    const dataset = scope.datasets.find(item => item.name === step.dataset || item.id === step.dataset)
    return { ...scope, books: [...scope.books.filter(book => book.alias !== step.workbook), { alias: step.workbook, dataset, sheet: dataset?.sheets?.[0]?.name }] }
  }
  if (step.action === 'select_sheet') {
    return { ...scope, books: scope.books.map(book => book.alias === step.workbook ? { ...book, sheet: step.sheet } : book) }
  }
  if (step.action === 'if') {
    const yes = scopeBefore(scope, step.then)
    const no = scopeBefore(scope, step.else)
    return { ...scope, variables: yes.variables.filter(item => no.variables.some(other => other.name === item.name && other.kind === item.kind)),
      books: yes.books.filter(book => no.books.some(other => other.alias === book.alias && other.dataset === book.dataset && other.sheet === book.sheet)) }
  }
  if (!('into' in step) || !step.into) return scope
  const dataset = step.action === 'import' ? scope.datasets.find(item => item.name === step.dataset || item.id === step.dataset) : undefined
  const list = step.action === 'import' || step.action === 'read_range' || step.action === 'read_column' || step.action === 'append_variable'
    || step.action === 'read' && step.mode === 'table'
    || step.action === 'set' && typeof step.value === 'string' && /^=\s*\[/.test(step.value)
  return addVariable(scope, { name: step.into, kind: list ? 'list' : 'value', ...(dataset ? { columns: dataset.columns } : {}) })
}

export function scopeBefore(scope: BuilderScope, steps: Step[]): BuilderScope {
  return steps.reduce(output, scope)
}

export function loopScope(scope: BuilderScope, step: Extract<Step, { action: 'foreach' | 'foreach_row' | 'repeat' | 'while' }>): BuilderScope {
  if (step.action === 'while') return scope
  if (step.action === 'foreach_row' || step.action === 'repeat') return addVariable(scope, { name: step.item, kind: 'rowNumber' })
  const source = scope.variables.find(item => item.name === step.source)
  return addVariable(scope, { name: step.item, kind: source?.columns ? 'row' : 'value', columns: source?.columns })
}

export function variableOptions(scope: BuilderScope) {
  return scope.variables.flatMap(variable => [
    { value: variable.name, label: variable.name + (variable.kind === 'rowNumber' ? ' (current row / iteration)' : '') },
    ...(variable.kind === 'row' ? (variable.columns ?? []).map(column => ({ value: variable.name + '[' + JSON.stringify(column) + ']', label: variable.name + ' · ' + column })) : []),
  ])
}

export function listOptions(scope: BuilderScope) {
  return scope.variables.filter(variable => variable.kind === 'list').flatMap(variable => [
    { value: variable.name, label: variable.name + (variable.columns ? ' (all records)' : '') },
    ...(variable.columns ?? []).map(column => ({ value: 'column(' + variable.name + ', ' + JSON.stringify(column) + ')', label: variable.name + ' · ' + column })),
  ])
}
