import type { Dataset, Step } from '../../engine/types'
import { emptyScope, loopScope, scopeBefore, type BuilderScope } from './scope'

type Branch = 'then' | 'else' | 'body'
type Location = { index: number; branch: Branch }

export interface ActionList {
  prefix: string
  location: Location[]
  steps: Step[]
  scope: BuilderScope
  loopDepth: number
  context: string
}
export interface ActionRow {
  kind: 'action'
  key: string
  path: string
  list: ActionList
  index: number
  step: Step
  scope: BuilderScope
  context: string
  elseIf: boolean
  insert: Insertion
}
export interface BoundaryRow {
  kind: 'else' | 'end_if' | 'end_loop'
  key: string
  context: string
  insert: Insertion
  owner: ActionRow
}
export type SequenceRow = ActionRow | BoundaryRow
export interface Insertion {
  list: ActionList
  index: number
}

export function isLoop(step: Step): step is Extract<Step, { action: 'foreach' | 'foreach_row' | 'repeat' | 'while' }> {
  return step.action === 'foreach' || step.action === 'foreach_row' || step.action === 'repeat' || step.action === 'while'
}

export function buildSequence(steps: Step[], datasets: Dataset[], visibleElse: string[]) {
  const rows: SequenceRow[] = []
  const root: ActionList = { prefix: '', location: [], steps, scope: { ...emptyScope, datasets }, loopDepth: 0, context: '' }

  function child(row: ActionRow, branch: Branch): ActionList {
    const step = row.step
    if (branch === 'body' && !isLoop(step)) throw new Error('Expected loop')
    if (branch !== 'body' && step.action !== 'if') throw new Error('Expected condition')
    const children = branch === 'body' && isLoop(step) ? step.body : step.action === 'if' ? step[branch as 'then' | 'else'] : []
    const suffix = branch === 'body' ? '.' : '.' + branch + '.'
    const context = branch === 'body' ? 'Loop ' + row.path : (branch === 'then' ? 'True' : 'False') + ' of If ' + row.path
    return {
      prefix: row.path + suffix, location: [...row.list.location, { index: row.index, branch }],
      steps: children, scope: branch === 'body' && isLoop(step) ? loopScope(row.scope, step) : row.scope,
      loopDepth: row.list.loopDepth + (branch === 'body' ? 1 : 0), context,
    }
  }

  function actionRow(list: ActionList, index: number, elseIf = false): ActionRow {
    const step = list.steps[index]
    const path = list.prefix + (index + 1)
    const row: ActionRow = {
      kind: 'action', key: path, path, list, index, step,
      scope: scopeBefore(list.scope, list.steps.slice(0, index)), context: list.context,
      elseIf, insert: { list, index: index + 1 },
    }
    if (step.action === 'if') row.insert = { list: child(row, 'then'), index: 0 }
    else if (isLoop(step)) row.insert = { list: child(row, 'body'), index: 0 }
    return row
  }

  function condition(row: ActionRow, outer: ActionRow) {
    rows.push(row)
    visit(child(row, 'then'))
    const otherwise = child(row, 'else')
    if (otherwise.steps.length === 1 && otherwise.steps[0].action === 'if') {
      condition(actionRow(otherwise, 0, true), outer)
      return
    }
    if (otherwise.steps.length || visibleElse.includes(row.path)) {
      rows.push({ kind: 'else', key: row.path + ':else', owner: row, context: 'If ' + row.path, insert: { list: otherwise, index: 0 } })
      visit(otherwise)
    }
    rows.push({ kind: 'end_if', key: outer.path + ':end', owner: row, context: 'If ' + outer.path, insert: { list: outer.list, index: outer.index + 1 } })
  }

  function visit(list: ActionList) {
    list.steps.forEach((step, index) => {
      const row = actionRow(list, index)
      if (step.action === 'if') {
        condition(row, row)
      } else {
        rows.push(row)
        if (isLoop(step)) {
          visit(child(row, 'body'))
          rows.push({ kind: 'end_loop', key: row.path + ':end', owner: row, context: 'Loop ' + row.path, insert: { list, index: index + 1 } })
        }
      }
    })
  }

  visit(root)
  return { rows, root, child }
}

export function replaceList(root: Step[], location: Location[], next: Step[]): Step[] {
  if (!location.length) return next
  const [{ index, branch }, ...rest] = location
  const step = root[index]
  let replacement: Step
  if (step.action === 'if' && branch !== 'body') {
    replacement = { ...step, [branch]: replaceList(step[branch], rest, next) }
  } else if (isLoop(step) && branch === 'body') {
    replacement = { ...step, body: replaceList(step.body, rest, next) }
  } else {
    throw new Error('Invalid action list')
  }
  return root.map((item, i) => i === index ? replacement : item)
}

export function remapPath(path: string, prefix: string, indices: number[]) {
  if (!path.startsWith(prefix)) return path
  const rest = path.slice(prefix.length)
  const match = /^(\d+)(?=\.|$)/.exec(rest)
  if (!match) return path
  const mapped = indices[Number(match[1]) - 1]
  if (mapped === undefined || mapped < 0) return ''
  return prefix + (mapped + 1) + rest.slice(match[1].length)
}

export function newLabelName(list: Step[], base = 'Label') {
  const names = new Set(list.flatMap(step => step.action === 'label' ? [step.name] : []))
  let number = 1
  let name = base
  while (names.has(name)) name = base + ' ' + ++number
  return name
}
