import { useState } from 'react'
import { FiCode, FiGitBranch, FiMousePointer, FiPlay, FiPlus, FiSave, FiSquare, FiTrash2 } from 'react-icons/fi'
import { Button, IconButton } from '../../components/ui/components/button/Button'
import { Input } from '../../components/ui/components/input/Input'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import { Card } from '../../components/ui/components/card/Card'
import { EmptyState } from '../../components/ui/components/empty-state/EmptyState'
import { parseWorkflow, serializeWorkflow } from '../../engine/parser'
import type { Dataset, Locator, Workflow } from '../../engine/types'
import { ScriptEditor } from '../scripting/ScriptEditor'
import { StepList } from './StepList'
import common from '../../components/AppShell.module.css'
import s from './WorkflowEditor.module.css'

interface Props {
  workflow: Workflow; workflows: Workflow[]; elements: Locator[]; datasets: Dataset[]
  running: boolean; picking: boolean; activePath: string; saveState: string
  onChange: (workflow: Workflow) => void; onSelect: (id: string) => void
  onNew: () => void; onDelete: () => void; onPick: () => void; onStopPick: () => void
  onRun: (workflow: Workflow) => void; onStop: () => void; onSave: () => void
  onError: (message: string) => void
}

export function WorkflowEditor(props: Props) {
  const { workflow, workflows, elements, datasets, running, picking, activePath, saveState } = props
  const [mode, setMode] = useState<'visual' | 'script'>('visual')
  const canonical = serializeWorkflow(workflow)
  const [draft, setDraft] = useState({ source: canonical, canonical, error: '' })
  const source = draft.error || draft.canonical === canonical ? draft.source : canonical
  const scriptError = draft.error

  function changeSource(text: string) {
    try {
      const parsed = parseWorkflow(text, workflow.id)
      setDraft({ source: text, canonical: serializeWorkflow(parsed), error: '' })
      props.onChange(parsed)
    } catch (error) {
      setDraft({ source: text, canonical, error: error instanceof Error ? error.message : String(error) })
    }
  }

  function switchMode(next: 'visual' | 'script') {
    if (mode === next) return
    if (next === 'visual' && scriptError) return
    if (next === 'script') setDraft({ source: canonical, canonical, error: '' })
    setMode(next)
  }

  return <div className={s.editor}>
    <div className={common.row + ' ' + common.between}>
      <h2 className={common.sectionTitle}>Workflows</h2>
      <Button size="sm" leadingIcon={<FiPlus />} disabled={running || picking || Boolean(scriptError)} onClick={props.onNew}>New</Button>
    </div>
    <Card className={common.card}>
      <div className={s.workflowSelect}>
        <Dropdown label="Active workflow" size="sm" value={workflow.id} options={workflows.map(item => ({ value: item.id, label: item.name || 'Untitled workflow' }))}
          disabled={running || picking || Boolean(scriptError)} onValueChange={props.onSelect} />
        <IconButton label="Delete workflow" title="Delete workflow" size="sm" variant="ghost" disabled={running || picking} onClick={props.onDelete}><FiTrash2 /></IconButton>
      </div>
      <label className={common.field}><span>Workflow name</span><Input value={workflow.name} disabled={running || mode === 'script'} onValueChange={name => props.onChange({ ...workflow, name })} /></label>
      <div className={common.row + ' ' + common.between}>
        <span className={common.muted}>{workflow.steps.length} top-level actions · {saveState}</span>
        <Button size="sm" variant="ghost" leadingIcon={<FiSave />} disabled={running || Boolean(scriptError)} onClick={props.onSave}>Save</Button>
      </div>
      <div className={s.runToolbar}>
        <Button variant={running ? 'destructive' : 'primary'} leadingIcon={running ? <FiSquare /> : <FiPlay />}
          disabled={!running && (!workflow.steps.length || Boolean(scriptError) || picking)}
          onClick={() => running ? props.onStop() : props.onRun(workflow)}>{running ? 'Stop workflow' : 'Run workflow'}</Button>
        <Button variant="secondary" leadingIcon={<FiMousePointer />} disabled={running || Boolean(scriptError)}
          onClick={picking ? props.onStopPick : props.onPick}>{picking ? 'Cancel pick' : 'Pick element'}</Button>
      </div>
    </Card>
    <div className={s.mode} role="group" aria-label="Workflow editor mode">
      <Button size="sm" variant={mode === 'visual' ? 'secondary' : 'ghost'} aria-pressed={mode === 'visual'}
        disabled={Boolean(scriptError)} onClick={() => switchMode('visual')} leadingIcon={<FiGitBranch />}>Visual</Button>
      <Button size="sm" variant={mode === 'script' ? 'secondary' : 'ghost'} aria-pressed={mode === 'script'}
        onClick={() => switchMode('script')} leadingIcon={<FiCode />}>Script</Button>
    </div>
    {mode === 'visual' ? <>
      {!workflow.steps.length && <Card className={common.card}><EmptyState title="Build your first workflow"
        description="Pick a page element or add an action below. Combine actions with variables, conditions and loops."
        icon={<FiGitBranch size={28} />} /></Card>}
      <StepList steps={workflow.steps} onChange={steps => props.onChange({ ...workflow, steps })} elements={elements}
        datasets={datasets} disabled={running || picking} activePath={activePath} />
    </> : <ScriptEditor source={source} error={scriptError} onChange={changeSource} disabled={running || picking}
      onCopy={() => void navigator.clipboard.writeText(source).catch(error => props.onError(String(error)))} />}
  </div>
}
