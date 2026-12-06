import { Fragment, useState, type DragEvent } from 'react'
import { FiArrowDown, FiArrowUp, FiChevronDown, FiChevronRight, FiCode, FiCopy, FiDatabase, FiGitBranch, FiGlobe, FiList, FiMousePointer, FiPlus, FiRepeat, FiTrash2 } from 'react-icons/fi'
import { Button, IconButton } from '../../components/ui/components/button/Button'
import { Tooltip } from '../../components/ui/components/tooltip/Tooltip'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import { Card } from '../../components/ui/components/card/Card'
import { actions, newStep, type Action, type Dataset, type Interaction, type Locator, type Step } from '../../engine/types'
import { StepFields } from './StepFields'
import { conditionSummary } from '../../engine/conditions'
import { ScopeContext } from './scope'
import { buildSequence, isLoop, newLabelName, remapPath, replaceList, type ActionList, type ActionRow, type Insertion } from './sequence'
import type { EditorSession } from '../../storage/panelSession'
import common from '../../components/AppShell.module.css'
import s from './WorkflowEditor.module.css'

function iconFor(action: Action) {
  switch (action) {
    case 'navigate': case 'get_url': case 'wait': case 'refresh': case 'go_back': case 'go_forward': case 'wait_url': return FiGlobe
    case 'if': case 'compare': return FiGitBranch
    case 'foreach': case 'foreach_row': case 'repeat': case 'while': return FiRepeat
    case 'import': case 'export': case 'open_workbook': case 'select_sheet': case 'read_cell': case 'read_range': case 'read_column': case 'find_row': case 'write_cell': case 'append_row': case 'export_workbook': return FiDatabase
    case 'script': case 'set': case 'assert': return FiCode
    case 'read': case 'log': return FiList
    default: return FiMousePointer
  }
}

function summary(step: Step, elements: Locator[]): string {
  if ('target' in step) return elements.find(item => item.id === step.target)?.name ?? (step.target || 'Choose element')
  switch (step.action) {
    case 'navigate': return String(step.url || 'Choose page')
    case 'get_url': return '→ ' + step.into
    case 'if': case 'assert': case 'compare': case 'while': case 'wait_url': return conditionSummary(step.condition)
    case 'repeat': return String(step.times) + ' times'
    case 'delay': return String(step.milliseconds) + ' ms'
    case 'press_focused': return String(step.value) + ' · Current focus'
    case 'type_text': return String(step.value) + ' · Current focus'
    case 'scroll_page': return String(step.pixels) + ' px'
    case 'append_variable': return '→ ' + step.into
    case 'foreach': return step.item + ' in ' + step.source
    case 'import': case 'open_workbook': return step.dataset || 'Choose dataset'
    case 'select_sheet': return step.workbook + ' · ' + step.sheet
    case 'foreach_row': return step.item + ' in ' + step.workbook
    case 'read_cell': case 'write_cell': return step.workbook + ' · ' + String(step.column) + ' / ' + String(step.row)
    case 'read_range': return step.workbook + ' · ' + String(step.range)
    case 'read_column': case 'find_row': return step.workbook + ' · ' + String(step.column)
    case 'append_row': return step.workbook
    case 'export_workbook': return step.filename
    case 'export': return step.filename
    case 'script': return step.into ? '→ ' + step.into : 'Custom statements'
    case 'set': return step.into + ' = ' + String(step.value)
    case 'label': return step.name
    case 'goto': return step.label || 'Choose destination'
    case 'comment': return step.text || 'Add a description'
    case 'log': return String(step.value)
    case 'confirm': return String(step.message)
    default: return ''
  }
}

interface ListProps {
  steps: Step[]
  onChange: (steps: Step[]) => void
  elements: Locator[]
  datasets: Dataset[]
  disabled: boolean
  activePath?: string
  onPickStep: (step: Interaction) => void
  state: EditorSession
  onState: (change: Partial<EditorSession>) => void
  onError: (message: string) => void
}

function ActionPicker({ insertion, disabled, onAdd }: {
  insertion: Insertion
  disabled: boolean
  onAdd: (action: Action) => void
}) {
  const [action, setAction] = useState<Action>('click')
  const [category, setCategory] = useState('all')
  const available = actions.filter(item => insertion.list.loopDepth || !['break', 'continue'].includes(item.value))
  const groups = [...new Set(available.map(item => item.group))].sort()
  const choices = available.filter(item => category === 'all' || category === item.group).sort((a, b) => a.group.localeCompare(b.group))
  return <div className={s.addActions}>
    <Dropdown label="Action category" size="sm" value={category} disabled={disabled}
      options={[{ value: 'all', label: 'All action categories' }, ...groups.map(group => ({ value: group, label: group }))]}
      onValueChange={next => {
        setCategory(next)
        if (next !== 'all' && !available.some(item => item.value === action && item.group === next)) {
          setAction(available.find(item => item.group === next)!.value)
        }
      }} />
    <div className={s.addRow}>
      <Dropdown label="New action" size="sm" value={action} disabled={disabled} onValueChange={value => setAction(value as Action)}
        options={choices.map(item => ({ value: item.value, label: item.group + ' · ' + item.label }))} />
      <Button size="sm" variant="secondary" leadingIcon={<FiPlus />} disabled={disabled} onClick={() => onAdd(action)}>Add</Button>
    </div>
  </div>
}

export function StepList({ steps, onChange, elements, datasets, disabled, activePath, onPickStep, state, onState, onError }: ListProps) {
  const sequence = buildSequence(steps, datasets, state.visibleElse ?? [])
  const { rows, root } = sequence
  const [insertionKey, setInsertionKey] = useState('')
  const [dragging, setDragging] = useState('')
  const [drop, setDrop] = useState<{ key: string; after: boolean } | null>(null)
  const actionRows = rows.filter((row): row is ActionRow => row.kind === 'action')
  const source = actionRows.find(row => row.key === dragging)
  const selectedRow = rows.find(row => row.key === insertionKey)
  const insertion = selectedRow?.insert ?? { list: root, index: root.steps.length }
  const normalizedPath = activePath?.replace(/\[\d+\]/g, '')
  const numbers = new Map(rows.map((row, index) => [row.key, index + 1]))
  const contextLabel = (context: string) => context.replace(/(If|Loop) ([\d.]+(?:then\.|else\.)?[\w.]*)/g, (match, kind, path) => numbers.has(path) ? kind + ' #' + numbers.get(path) : match)

  function changeList(list: ActionList, next: Step[], indices: number[], selected?: string) {
    const remap = (path: string) => remapPath(path, list.prefix, indices)
    onState({
      expanded: selected === undefined ? state.expanded.map(remap).filter(Boolean) : selected ? [selected] : [],
      collapsed: state.collapsed.map(remap).filter(Boolean),
      visibleElse: (state.visibleElse ?? []).map(remap).filter(Boolean),
    })
    onChange(replaceList(steps, list.location, next))
    setInsertionKey('')
  }

  function update(row: ActionRow, step: Step) {
    const next = row.list.steps.map((item, i) => i === row.index ? step : item)
    if (row.step.action === 'label' && step.action === 'label') {
      const previous = row.step.name
      for (let i = 0; i < next.length; i++) {
        const item = next[i]
        if (item.action === 'goto' && item.label === previous) next[i] = { ...item, label: step.name }
      }
    }
    onChange(replaceList(steps, row.list.location, next))
  }

  function add(insertion: Insertion, action: Action) {
    const { list, index } = insertion
    if (list.location.length > 20 || (list.location.length === 20 && ['if', 'foreach', 'foreach_row', 'repeat', 'while'].includes(action))) {
      onError('Workflow nesting cannot exceed 20 levels.')
      return
    }
    let step = newStep(action)
    if (step.action === 'label') step = { ...step, name: newLabelName(list.steps) }
    const next = [...list.steps]
    next.splice(index, 0, step)
    changeList(list, next, list.steps.map((_, i) => i >= index ? i + 1 : i), list.prefix + (index + 1))
    setInsertionKey(list.prefix + (index + 1))
  }

  function move(row: ActionRow, to: number) {
    if (row.elseIf || to < 0 || to >= row.list.steps.length || to === row.index) return
    const next = [...row.list.steps]
    const order = next.map((_, index) => index)
    const [step] = next.splice(row.index, 1)
    next.splice(to, 0, step)
    order.splice(row.index, 1)
    order.splice(to, 0, row.index)
    changeList(row.list, next, row.list.steps.map((_, index) => order.indexOf(index)))
  }

  function duplicate(row: ActionRow) {
    const next = [...row.list.steps]
    let step = structuredClone(row.step)
    if (step.action === 'label') step = { ...step, name: newLabelName(next, step.name || 'Label') }
    next.splice(row.index + 1, 0, step)
    changeList(row.list, next, row.list.steps.map((_, i) => i > row.index ? i + 1 : i), row.list.prefix + (row.index + 2))
  }

  function remove(row: ActionRow) {
    if (row.step.action === 'label') {
      const name = row.step.name
      if (row.list.steps.some(item => item.action === 'goto' && item.label === name)) {
        onError('Remove or change the Go to actions referencing this label first.')
        return
      }
    }
    changeList(row.list, row.list.steps.filter((_, i) => i !== row.index), row.list.steps.map((_, i) => i === row.index ? -1 : i > row.index ? i - 1 : i), '')
  }

  function addElse(row: ActionRow, condition: boolean) {
    if (row.step.action !== 'if' || row.step.else.length) return
    if (condition) {
      const list = sequence.child(row, 'else')
      add({ list, index: 0 }, 'if')
    } else {
      onState({ visibleElse: [...new Set([...(state.visibleElse ?? []), row.path])], expanded: [] })
      setInsertionKey(row.path + ':else')
    }
  }

  function toggleInsertion(key: string) {
    setInsertionKey(current => current === key ? '' : key)
  }

  function endDrag() {
    setDragging('')
    setDrop(null)
  }

  function position(event: DragEvent<HTMLDivElement>, row: ActionRow) {
    if (disabled || !source || source.elseIf || row.elseIf || source.list.prefix !== row.list.prefix || source.key === row.key) return null
    const bounds = event.currentTarget.getBoundingClientRect()
    return { key: row.key, after: event.clientY >= bounds.top + bounds.height / 2 }
  }

  return <div className={s.flow}>
    {rows.map((row, number) => {
      if (row.kind !== 'action') {
        const title = row.kind === 'else' ? 'Else' : row.kind === 'end_if' ? 'End if' : 'End loop'
        const Icon = row.kind === 'end_loop' ? FiRepeat : FiGitBranch
        return <Fragment key={row.key}>
          <div className={s.nodeWrap} data-boundary={row.kind} data-boundary-path={row.key} data-selected={selectedRow?.key === row.key}>
            <div className={s.nodeRail}><span>{number + 1}</span></div>
            <Card className={s.node}>
              <button type="button" className={s.boundaryHeader} aria-pressed={selectedRow?.key === row.key} onClick={() => toggleInsertion(row.key)}>
                <span className={s.nodeIcon}><Icon size={15} /></span>
                <span className={s.nodeText}>
                  <strong>{title}</strong>
                  <span>{contextLabel(row.context)}</span>
                </span>
              </button>
              {row.kind === 'end_if' && row.owner.step.action === 'if' && !row.owner.step.else.length && !state.visibleElse?.includes(row.owner.path) && <div className={s.boundaryOptions}>
                <Button size="sm" variant="ghost" disabled={disabled} onClick={() => addElse(row.owner, true)}>Add Else if</Button>
                <Button size="sm" variant="ghost" disabled={disabled} onClick={() => addElse(row.owner, false)}>Add Else</Button>
              </div>}
            </Card>
          </div>
        </Fragment>
      }
      const { step, path } = row
      const Icon = iconFor(step.action)
      const open = state.expanded.includes(path)
      const label = step.action === 'if'
        ? (row.elseIf ? 'Else if' : 'If') + ' #' + (number + 1)
        : actions.find(item => item.value === step.action)?.label
      const context = row.context
      const labels = row.list.steps.flatMap(item => item.action === 'label' ? [item.name] : [])
      const active = normalizedPath === path
      const startsBlock = step.action === 'if' || isLoop(step)
      return <Fragment key={row.key}>
        <div className={s.nodeWrap} data-step-path={path} data-selected={selectedRow?.key === path} data-dragging={dragging === path} data-drop={drop?.key === path ? drop.after ? 'after' : 'before' : undefined}
          onDragOver={event => {
            const target = position(event, row)
            if (!target) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            setDrop(target)
          }}
          onDragLeave={event => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDrop(null)
          }}
          onDrop={event => {
            const target = position(event, row)
            if (!target || !source) return
            event.preventDefault()
            const slot = row.index + Number(target.after)
            move(source, slot > source.index ? slot - 1 : slot)
            endDrag()
          }}>
          <div className={s.nodeRail}><span>{number + 1}</span></div>
          <Card className={s.node} data-active={Boolean(active)}>
            <div className={s.nodeHeader}>
              <button type="button" className={s.dragHandle} aria-label="Drag to reorder" draggable={!disabled && !row.elseIf} disabled={disabled || row.elseIf}
                onDragStart={event => {
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', path)
                  const card = event.currentTarget.closest('[data-step-path]')
                  if (card) event.dataTransfer.setDragImage(card, 16, 16)
                  setDragging(path)
                  setDrop(null)
                }} onDragEnd={endDrag}>⠿</button>
              <button className={s.nodeTitle} type="button" onClick={() => { toggleInsertion(path); onState({ expanded: open ? [] : [path] }) }} aria-expanded={open}>
                <span className={s.nodeIcon}><Icon size={15} /></span>
                <span className={s.nodeText}>
                  <strong>{label}</strong>
                  {summary(step, elements) && <span>{summary(step, elements)}</span>}
                  {context && <span className={s.sequenceContext}>{contextLabel(context)}</span>}
                </span>
                {open ? <FiChevronDown /> : <FiChevronRight />}
              </button>
            </div>
            {open && <ScopeContext.Provider value={row.scope}><div className={s.nodeBody}>
              <fieldset disabled={disabled} className={s.fieldset}>
                <StepFields step={step} onChange={next => update(row, next)} elements={elements} datasets={datasets} onPickStep={onPickStep} disabled={disabled} labels={labels} />
              </fieldset>
              {startsBlock && <p className={common.muted}>{step.action === 'if' ? 'Actions after If run when the condition is true.' : 'Actions before End loop repeat in this loop.'}</p>}
              <div className={s.nodeControls}>
                <Tooltip content="Move up"><IconButton label="Move up" size="sm" variant="ghost" disabled={disabled || row.elseIf || row.index === 0} onClick={() => move(row, row.index - 1)}><FiArrowUp /></IconButton></Tooltip>
                <Tooltip content="Move down"><IconButton label="Move down" size="sm" variant="ghost" disabled={disabled || row.elseIf || row.index === row.list.steps.length - 1} onClick={() => move(row, row.index + 1)}><FiArrowDown /></IconButton></Tooltip>
                <Tooltip content="Duplicate step"><IconButton label="Duplicate step" size="sm" variant="ghost" disabled={disabled || row.elseIf} onClick={() => duplicate(row)}><FiCopy /></IconButton></Tooltip>
                <span className={common.grow} />
                <Tooltip content={startsBlock ? 'Delete entire block' : 'Delete step'}><IconButton label="Delete step" size="sm" variant="ghost" disabled={disabled} onClick={() => {
                  if (startsBlock && (step.action === 'if' ? step.then.length + step.else.length : step.body.length) && !window.confirm('Delete this block and all its actions?')) return
                  remove(row)
                }}><FiTrash2 /></IconButton></Tooltip>
              </div>
            </div></ScopeContext.Provider>}
          </Card>
        </div>
      </Fragment>
    })}
    <div className={s.addActions}>
      {selectedRow && <span className={common.muted}>Adding after step {numbers.get(selectedRow.key)}{insertion.list.context ? ' · ' + contextLabel(insertion.list.context) : ''}</span>}
      <ActionPicker key={insertion.list.prefix} insertion={insertion} disabled={disabled} onAdd={action => add(insertion, action)} />
    </div>
  </div>
}
