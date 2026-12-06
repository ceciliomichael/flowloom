import { FiCode, FiGitBranch, FiMousePointer, FiPlay, FiPlus, FiSave, FiSquare, FiTrash2 } from 'react-icons/fi'
import { Button, IconButton } from '../../components/ui/components/button/Button'
import { Tooltip } from '../../components/ui/components/tooltip/Tooltip'
import { Input } from '../../components/ui/components/input/Input'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import { Card } from '../../components/ui/components/card/Card'
import { EmptyState } from '../../components/ui/components/empty-state/EmptyState'
import { parseWorkflow, serializeWorkflow } from '../../engine/parser'
import type { Dataset, Interaction, Locator, Workflow } from '../../engine/types'
import type { EditorSession } from '../../storage/panelSession'
import { ScriptEditor } from '../scripting/ScriptEditor'
import { StepList } from './StepList'
import common from '../../components/AppShell.module.css'
import s from './WorkflowEditor.module.css'

interface Props {
  workflow: Workflow; workflows: Workflow[]; elements: Locator[]; datasets: Dataset[]
  running: boolean; picking: boolean; activePath: string; saveState: string
  runBlockedReason?: string
  state: EditorSession
  onState: (change: Partial<EditorSession>) => void
  onChange: (workflow: Workflow) => void; onSelect: (id: string) => void
  onNew: () => void; onDelete: () => void; onPick: () => void; onStopPick: () => void
  onPickStep: (step: Interaction) => void
  onRun: (workflow: Workflow) => void; onStop: () => void; onSave: () => void
  onError: (message: string) => void
}

export function WorkflowEditor(props: Props) {
  const { workflow, workflows, elements, datasets, running, picking, activePath, saveState } = props
  const { mode } = props.state
  const canonical = serializeWorkflow(workflow)
  const draft = props.state.script ?? { source: canonical, canonical, error: '' }
  const source = draft.error || draft.canonical === canonical ? draft.source : canonical
  const scriptError = draft.error

  function changeSource(text: string) {
    try {
      const parsed = parseWorkflow(text, workflow.id)
      props.onState({ script: { source: text, canonical: serializeWorkflow(parsed), error: '' }, expanded: [], collapsed: [], visibleElse: [] })
      props.onChange(parsed)
    } catch (error) {
      props.onState({ script: { source: text, canonical, error: error instanceof Error ? error.message : String(error) } })
    }
  }

  function switchMode(next: 'visual' | 'script') {
    if (mode === next) return
    if (next === 'visual' && scriptError) return
    props.onState({ mode: next })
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
        <Tooltip content="Delete workflow"><IconButton label="Delete workflow" size="sm" variant="ghost" disabled={running || picking} onClick={props.onDelete}><FiTrash2 /></IconButton></Tooltip>
      </div>
      <label className={common.field}><span>Workflow name</span><Input value={workflow.name} disabled={running || mode === 'script'} onValueChange={name => props.onChange({ ...workflow, name })} /></label>
      <div className={common.row + ' ' + common.between}>
        <span className={common.muted} role="status">{workflow.steps.length} top-level actions · {scriptError ? 'Unsaved · Invalid YAML' : saveState}</span>
        <Button size="sm" variant="ghost" leadingIcon={<FiSave />} aria-keyshortcuts="Control+S Meta+S" disabled={running || picking || Boolean(scriptError)} onClick={props.onSave}>Save</Button>
      </div>
      <p className={common.muted}>Ctrl + S to save permanently. Save before closing Chrome or reloading the extension.</p>
      <div className={s.runToolbar}>
        <Button variant={running ? 'destructive' : 'primary'} leadingIcon={running ? <FiSquare /> : <FiPlay />}
          disabled={!running && (!workflow.steps.length || Boolean(scriptError) || picking || Boolean(props.runBlockedReason))}
          onClick={() => running ? props.onStop() : props.onRun(workflow)}>{running ? 'Stop workflow' : 'Run workflow'}</Button>
        <Button variant="secondary" leadingIcon={<FiMousePointer />} disabled={running || Boolean(scriptError)}
          onClick={picking ? props.onStopPick : props.onPick}>{picking ? 'Cancel pick' : 'Pick element'}</Button>
      </div>
      {!running && workflow.steps.length > 0 && props.runBlockedReason && <p className={common.muted}>{props.runBlockedReason}</p>}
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
        datasets={datasets} disabled={running || picking} activePath={activePath} onPickStep={props.onPickStep} state={props.state} onState={props.onState} onError={props.onError} />
    </> : <ScriptEditor source={source} error={scriptError} onChange={changeSource} disabled={running || picking}
      onError={props.onError} />}
  </div>
}
