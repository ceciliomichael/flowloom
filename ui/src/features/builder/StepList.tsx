import { useState } from 'react'
import { FiArrowDown, FiArrowUp, FiChevronDown, FiChevronRight, FiCode, FiCopy, FiDatabase, FiGitBranch, FiGlobe, FiList, FiMousePointer, FiPlus, FiRepeat, FiTrash2 } from 'react-icons/fi'
import { Button, IconButton } from '../../components/ui/components/button/Button'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import { Card } from '../../components/ui/components/card/Card'
import { actions, newStep, type Action, type Dataset, type Locator, type Step } from '../../engine/types'
import { StepFields } from './StepFields'
import common from '../../components/AppShell.module.css'
import s from './WorkflowEditor.module.css'

function iconFor(action: Action) {
  switch (action) {
    case 'navigate': case 'wait': return FiGlobe
    case 'if': return FiGitBranch
    case 'foreach': case 'foreach_row': return FiRepeat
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
    case 'if': case 'assert': return step.condition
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
  prefix?: string
  activePath?: string
  depth?: number
}

export function StepList({ steps, onChange, elements, datasets, disabled, prefix = '', activePath, depth = 0 }: ListProps) {
  const [expanded, setExpanded] = useState<number | null>(null)
  const [action, setAction] = useState<Action>('click')
  const [dragging, setDragging] = useState<number | null>(null)
  const update = (index: number, step: Step) => onChange(steps.map((item, i) => i === index ? step : item))
  const move = (from: number, to: number) => {
    if (to < 0 || to >= steps.length || from === to) return
    const next = [...steps]
    const [step] = next.splice(from, 1)
    next.splice(to, 0, step)
    onChange(next)
    setExpanded(to)
  }
  const childProps = { elements, datasets, disabled, activePath, depth: depth + 1 }
  return <div className={s.flow}>
    {steps.map((step, index) => {
      const path = prefix + (index + 1)
      const Icon = iconFor(step.action)
      const open = expanded === index
      const normalizedPath = activePath?.replace(/\[\d+\]/g, '')
      const active = normalizedPath === path || normalizedPath?.startsWith(path + '.')
      return <div key={index} className={s.nodeWrap} onDragOver={event => { if (dragging !== null) event.preventDefault() }}
        onDrop={event => { event.preventDefault(); event.stopPropagation(); if (!disabled && dragging !== null) move(dragging, index); setDragging(null) }}>
        <div className={s.nodeRail}><span>{index + 1}</span></div>
        <Card className={s.node} data-active={Boolean(active)}>
          <div className={s.nodeHeader}>
            <button className={s.nodeTitle} type="button" onClick={() => setExpanded(open ? null : index)} aria-expanded={open}>
              <span className={s.nodeIcon}><Icon size={15} /></span>
              <span className={s.nodeText}><strong>{actions.find(item => item.value === step.action)?.label}</strong>
                <span>{summary(step, elements)}</span></span>
              {open ? <FiChevronDown /> : <FiChevronRight />}
            </button>
          </div>
          {open && <div className={s.nodeBody}>
            <fieldset disabled={disabled} className={s.fieldset}>
              <StepFields step={step} onChange={next => update(index, next)} elements={elements} datasets={datasets} />
            </fieldset>
            {step.action === 'if' && <div className={s.branchGroup}>
              <div className={s.branch}><span className={s.trueBranch}>TRUE</span>
                <StepList {...childProps} steps={step.then} prefix={path + '.then.'} onChange={then => update(index, { ...step, then })} /></div>
              <div className={s.branch}><span className={s.falseBranch}>FALSE</span>
                <StepList {...childProps} steps={step.else} prefix={path + '.else.'} onChange={otherwise => update(index, { ...step, else: otherwise })} /></div>
            </div>}
            {(step.action === 'foreach' || step.action === 'foreach_row') && <div className={s.branch}><span className={s.loopBranch}>LOOP BODY</span>
              <StepList {...childProps} steps={step.body} prefix={path + '.'} onChange={body => update(index, { ...step, body })} /></div>}
            <div className={s.nodeControls}>
              <button className={s.dragHandle} title="Drag to reorder" aria-label="Drag to reorder" draggable={!disabled}
                onDragStart={event => { event.stopPropagation(); setDragging(index); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', path) }}
                onDragEnd={() => setDragging(null)} disabled={disabled}>⠿</button>
              <IconButton label="Move up" title="Move up" size="sm" variant="ghost" disabled={disabled || index === 0} onClick={() => move(index, index - 1)}><FiArrowUp /></IconButton>
              <IconButton label="Move down" title="Move down" size="sm" variant="ghost" disabled={disabled || index === steps.length - 1} onClick={() => move(index, index + 1)}><FiArrowDown /></IconButton>
              <IconButton label="Duplicate step" title="Duplicate step" size="sm" variant="ghost" disabled={disabled} onClick={() => { const next = [...steps]; next.splice(index + 1, 0, structuredClone(step)); onChange(next); setExpanded(index + 1) }}><FiCopy /></IconButton>
              <span className={common.grow} />
              <IconButton label="Delete step" title="Delete step" size="sm" variant="ghost" disabled={disabled} onClick={() => { onChange(steps.filter((_, i) => i !== index)); setExpanded(null) }}><FiTrash2 /></IconButton>
            </div>
          </div>}
        </Card>
      </div>
    })}
    <div className={s.addRow}>
      <Dropdown label="New action" size="sm" value={action} disabled={disabled || depth >= 20} onValueChange={value => setAction(value as Action)}
        options={actions.map(item => ({ value: item.value, label: item.group + ' · ' + item.label }))} />
      <Button size="sm" variant="secondary" leadingIcon={<FiPlus />} disabled={disabled || depth >= 20}
        onClick={() => { onChange([...steps, newStep(action)]); setExpanded(steps.length) }}>Add</Button>
    </div>
  </div>
}
