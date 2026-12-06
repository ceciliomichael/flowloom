import { useState } from 'react'
import { FiMousePointer, FiPlus, FiSearch, FiTarget, FiTrash2 } from 'react-icons/fi'
import { CopyButton } from '../../components/CopyButton'
import { Tooltip } from '../../components/ui/components/tooltip/Tooltip'
import { Button, IconButton } from '../../components/ui/components/button/Button'
import { Input } from '../../components/ui/components/input/Input'
import { Card } from '../../components/ui/components/card/Card'
import { EmptyState } from '../../components/ui/components/empty-state/EmptyState'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import { Dialog } from '../../components/ui/components/dialog/Dialog'
import { Badge } from '../../components/ui/components/badge/Badge'
import { CodeBlock } from '../../components/ui/components/markdown/code/CodeBlock'
import { actions, isInteraction, newStep, type Action, type Interaction, type Locator, type Step } from '../../engine/types'
import { validateSteps } from '../../engine/parser'
import { StepFields } from '../builder/StepFields'
import common from '../../components/AppShell.module.css'

const operations = [
  { value: 'none', label: 'Save element only' },
  { value: 'click', label: 'Click' },
  { value: 'double_click', label: 'Double click' },
  { value: 'hover', label: 'Hover element' },
  { value: 'scroll_to', label: 'Scroll to element' },
  { value: 'clear_field', label: 'Clear field' },
  { value: 'fill', label: 'Fill field' },
  { value: 'read', label: 'Read content / value' },
  { value: 'select', label: 'Select option' },
  { value: 'check', label: 'Check / uncheck' },
  { value: 'press', label: 'Press key' },
  { value: 'wait', label: 'Wait for element' },
]

export function CaptureDialog({ locator, assignment, elements, onClose, onSave }: {
  locator: Locator; assignment?: Interaction; elements: Locator[]; onClose: () => void; onSave: (locator: Locator, step: Step | null) => void
}) {
  const [name, setName] = useState(locator.name)
  const [id, setId] = useState(() => {
    const base = (locator.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'element').slice(0, 50)
    let candidate = base
    let n = 2
    while (elements.some(item => item.id === candidate)) candidate = base + '_' + n++
    return candidate
  })
  const [step, setStep] = useState<Step | null>(() =>
    newStep(locator.role === 'textbox' ? 'fill' : locator.role === 'checkbox' ? 'check' : locator.role === 'combobox' ? 'select' : 'click', id))
  const valid = name.trim() && /^[a-zA-Z0-9_-]{1,80}$/.test(id) && !elements.some(item => item.id === id)
  let stepError = ''
  let configuredStep: Step | null = null
  if (!assignment && step && isInteraction(step)) {
    try {
      configuredStep = validateSteps([{ ...step, target: id }])[0]
      if ('value' in step && step.value === '=') throw new Error('Enter an expression')
      if (step.action === 'read' && step.mode === 'attribute' && !step.attribute?.trim()) {
        throw new Error('Enter an attribute name')
      }
    } catch (error) {
      stepError = error instanceof Error ? error.message : String(error)
    }
  }
  return <Dialog open title="Element captured" description={assignment ? 'Name this element to assign it to your existing step. Its action settings will stay unchanged.' : 'Name this element and configure its action before saving.'} onOpenChange={open => { if (!open) onClose() }}
    actions={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid || Boolean(stepError)}
      onClick={() => onSave({ ...locator, name: name.trim(), id }, configuredStep)}>{assignment ? 'Assign to step' : step ? 'Save element & action' : 'Save element'}</Button></>}>
    <div className={common.stack}>
      <div className={common.row}><Badge>{locator.role || locator.tag}</Badge><span className={common.muted}>{locator.topFrame ? 'Main page' : 'Inside frame'}</span></div>
      <label className={common.field}><span>Display name</span><Input size="md" value={name} onValueChange={setName} /></label>
      <label className={common.field}><span>Script reference ID</span><Input size="md" value={id} onValueChange={setId} /></label>
      {!valid && <p className={common.danger}>Choose a unique ID using letters, numbers, underscores or hyphens.</p>}
      {assignment ? <div className={common.field}><span>Assign to existing action</span>
        <Badge>{actions.find(item => item.value === assignment.action)?.label}</Badge></div> : <><div className={common.field}><span>Interaction to add to workflow</span>
        <Dropdown label="Interaction" size="md" value={step?.action ?? 'none'} options={operations} onValueChange={value => {
          setStep(value === 'none' ? null : newStep(value as Action, id))
        }} /></div>
      {step && step.action !== 'click' && <div className={common.stack}>
        <h3 className={common.smallTitle}>Action configuration</h3>
        <StepFields step={step} onChange={setStep} elements={elements} datasets={[]} fixedTarget />
        {stepError && <p role="alert" className={common.danger}>{stepError}</p>}
      </div>}</>}
      <div className={common.compact}><span className={common.muted}>Captured locator candidates</span>
        <CodeBlock className={common.codePreview} code={locator.candidates.map(item => item.kind + ': ' + item.value).join('\n')} showHeader={false} wrap /></div>
    </div>
  </Dialog>
}

export function ElementsPanel({ elements, picking, running, onPick, onCancel, onDelete, onRename, onAdd, onError }: {
  elements: Locator[]; picking: boolean; running: boolean; onPick: () => void; onCancel: () => void
  onDelete: (id: string) => void; onRename: (id: string, name: string) => void; onAdd: (locator: Locator, action: Action) => void; onError: (text: string) => void
}) {
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState('')
  const [operation, setOperation] = useState<Action>('click')
  const filtered = elements.filter(item => (item.name + ' ' + item.id + ' ' + item.origin).toLowerCase().includes(search.toLowerCase()))
  return <div className={common.stack}>
    <div className={common.row + ' ' + common.between}><h2 className={common.sectionTitle}>Elements</h2>
      <Button size="sm" variant="primary" leadingIcon={<FiMousePointer />} disabled={running} onClick={picking ? onCancel : onPick}>{picking ? 'Cancel pick' : 'Pick element'}</Button>
    </div>
    <p className={common.muted}>Capture elements once and reuse them in any workflow on their website.</p>
    <Input leadingIcon={<FiSearch />} placeholder="Search captured elements" value={search} onValueChange={setSearch} />
    {!filtered.length && <Card className={common.card}><EmptyState title={elements.length ? 'No matching elements' : 'No elements captured'}
      description="Select Pick element, hover on the webpage, then click an element to capture its locator." icon={<FiTarget size={28} />} /></Card>}
    {filtered.map(item => <Card className={common.card} key={item.id}>
      <div className={common.row}>
        <div className={common.grow}><strong className={common.truncate}>{item.name}</strong><p className={common.muted + ' ' + common.truncate}>{item.id} · {item.origin}</p></div>
        <Badge>{item.role || item.tag}</Badge>
      </div>
      <div className={common.row}>
        <Button size="sm" variant="secondary" onClick={() => { setExpanded(expanded === item.id ? '' : item.id); setOperation('click') }}>{expanded === item.id ? 'Hide details' : 'Details'}</Button>
        <CopyButton text={item.id} label="Copy element reference" iconOnly onError={onError} />
        <span className={common.grow} />
        <Tooltip content="Delete element"><IconButton label="Delete element" size="sm" variant="ghost" disabled={running || picking}
          onClick={() => onDelete(item.id)}><FiTrash2 /></IconButton></Tooltip>
      </div>
      {expanded === item.id && <div className={common.stack}>
        <label className={common.field}><span>Display name</span><Input value={item.name} disabled={running} onValueChange={name => onRename(item.id, name)} /></label>
        <p className={common.muted}>{item.topFrame ? 'Main page' : item.frameUrl}</p>
        <CodeBlock className={common.codePreview} code={item.candidates.map(candidate => candidate.kind + ': ' + candidate.value).join('\n')} showHeader={false} wrap />
        <Dropdown label="Action to add" value={operation} size="sm" options={operations.filter(option => option.value !== 'none')} onValueChange={value => setOperation(value as Action)} />
        <Button size="sm" leadingIcon={<FiPlus />} disabled={running || picking} onClick={() => onAdd(item, operation)}>Add to current workflow</Button>
      </div>}
    </Card>)}
  </div>
}
