import { useEffect, useRef, useState } from 'react'
import { FiDownload, FiInfo, FiUpload, FiX } from 'react-icons/fi'
import { AppShell, type View } from './components/AppShell'
import { Alert } from './components/ui/components/alert/Alert'
import { Button, IconButton } from './components/ui/components/button/Button'
import { Dialog } from './components/ui/components/dialog/Dialog'
import { Card } from './components/ui/components/card/Card'
import { WorkflowEditor } from './features/builder/WorkflowEditor'
import { CaptureDialog, ElementsPanel } from './features/elements/ElementsPanel'
import { usePicker } from './features/elements/usePicker'
import { DataPanel } from './features/datasets/DataPanel'
import { useDatasets } from './features/datasets/useDatasets'
import { SchedulesPanel } from './features/schedules/SchedulesPanel'
import { ExecutionPanel } from './features/execution/ExecutionPanel'
import { useExecution } from './features/execution/useExecution'
import { downloadFile } from './features/datasets/files'
import { newStep, newWorkflow, type Locator, type Step, type Workflow } from './engine/types'
import { useWorkspace } from './storage/useWorkspace'
import { exportWorkspace, importWorkspace } from './storage/workflows'
import { isExtension } from './extension/browser'
import common from './components/AppShell.module.css'

interface Confirmation { message: string; finish: (accepted: boolean) => void }
type Destructive = { type: 'workflow' } | { type: 'element'; id: string } | { type: 'import'; file: File }

export default function App() {
  const [view, setView] = useState<View>('workflows')
  const [error, setError] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => localStorage.getItem('auto-ui-theme') === 'dark' ? 'dark' : 'light')
  const [captured, setCaptured] = useState<Locator | null>(null)
  const data = useDatasets(setError)
  const datasets = data.datasets
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [destructive, setDestructive] = useState<Destructive | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const { workspace, setWorkspace, saveState, loadError, save, flush } = useWorkspace()
  const picker = usePicker(setCaptured, setError)
  const execution = useExecution((message, signal) => new Promise<boolean>(resolve => {
    const finish = (accepted: boolean) => {
      signal.removeEventListener('abort', aborted)
      setConfirmation(null)
      resolve(accepted)
    }
    const aborted = () => finish(false)
    signal.addEventListener('abort', aborted, { once: true })
    if (signal.aborted) finish(false)
    else setConfirmation({ message, finish })
  }))
  const workflow = workspace?.workflows.find(item => item.id === workspace.activeId) ?? workspace?.workflows[0]
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('auto-ui-theme', theme)
  }, [theme])

  function updateWorkflow(next: Workflow) {
    setWorkspace(previous => previous ? { ...previous, workflows: previous.workflows.map(item => item.id === next.id ? next : item) } : previous)
  }

  function addStep(step: Step) {
    if (!workflow) return
    updateWorkflow({ ...workflow, steps: [...workflow.steps, step] })
    setView('workflows')
  }

  function createWorkflow() {
    const next = newWorkflow()
    setWorkspace(previous => previous ? { ...previous, workflows: [...previous.workflows, next], activeId: next.id } : previous)
    setView('workflows')
  }

  function saveElement(locator: Locator, step: Step | null) {
    setWorkspace(previous => {
      if (!previous) return previous
      return { ...previous, elements: [...previous.elements, locator],
        workflows: previous.workflows.map(item => item.id === workflow?.id && step
          ? { ...item, steps: [...item.steps, step] } : item) }
    })
    setCaptured(null)
    if (step) setView('workflows')
  }

  async function applyDestructive() {
    const pending = destructive
    setDestructive(null)
    if (!pending || !workspace) return
    if (pending.type === 'workflow') {
      const workflows = workspace.workflows.filter(item => item.id !== workflow?.id)
      if (!workflows.length) workflows.push(newWorkflow())
      setWorkspace({ ...workspace, workflows, activeId: workflows[0].id })
    } else if (pending.type === 'element') {
      setWorkspace({ ...workspace, elements: workspace.elements.filter(item => item.id !== pending.id) })
    } else {
      try {
        const next = importWorkspace(await pending.file.text())
        if (!next.workflows.length) {
          const fresh = newWorkflow()
          next.workflows = [fresh]
          next.activeId = fresh.id
        }
        setWorkspace(next)
        setView('workflows')
      } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    }
  }

  function run(next: Workflow) {
    if (!workspace) return
    setError('')
    setView('execution')
    void execution.run(next, workspace.elements, datasets, picker.tab)
  }

  function siteName() {
    if (!isExtension()) return 'Browser preview'
    try {
      const url = new URL(picker.tab?.url ?? '')
      return ['http:', 'https:'].includes(url.protocol) ? url.hostname : 'No accessible website'
    } catch { return 'No accessible website' }
  }

  return <AppShell view={view} onView={setView} site={siteName()} picking={picker.picking} running={execution.running}
    theme={theme} onTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
    <div className={common.stack}>
      {loadError && <Alert title="Unable to load workspace" tone="danger">{loadError}. Existing saved data has not been overwritten.</Alert>}
      {!workspace && !loadError && <p className={common.muted}>Loading local workspace…</p>}
      {!isExtension() && <Alert title="UI preview" icon={<FiInfo />}>Browser actions require the built Chrome extension. Data and script workflows can run here.</Alert>}
      {error && <Alert title="Auto UI" tone="danger"><div className={common.row}><span className={common.grow}>{error}</span><IconButton label="Dismiss message" variant="ghost" size="sm" onClick={() => setError('')}><FiX /></IconButton></div></Alert>}
      {execution.error && <Alert title="Background execution" tone="danger">{execution.error}</Alert>}
      {picker.picking && <Alert title="Element picker active" tone="warning">Hover over the webpage and click the highlighted element. Press Escape to cancel.</Alert>}
      {workspace && workflow && <>
        <section hidden={view !== 'workflows'}>
          <WorkflowEditor key={workflow.id} workflow={workflow} workflows={workspace.workflows} elements={workspace.elements} datasets={datasets}
            running={execution.running} picking={picker.picking} activePath={execution.activePath} saveState={saveState}
            onChange={updateWorkflow} onSelect={id => setWorkspace({ ...workspace, activeId: id })} onNew={createWorkflow}
            onDelete={() => setDestructive({ type: 'workflow' })} onPick={() => void picker.pick()} onStopPick={picker.cancel}
            onRun={run} onStop={execution.stop} onSave={save} onError={setError} />
          <Card className={common.card} style={{ marginTop: 14 }}>
            <h3 className={common.smallTitle}>Workspace files</h3>
            <p className={common.muted}>Back up or transfer workflows and captured element references. Saved workbooks, schedules and run history remain local and are excluded.</p>
            <div className={common.row + ' ' + common.wrap}>
              <Button size="sm" leadingIcon={<FiDownload />} disabled={execution.running} onClick={() => {
                try { downloadFile(new Blob([exportWorkspace(workspace)], { type: 'application/json' }), 'auto-ui-workspace.json') }
                catch (failure) { setError(String(failure)) }
              }}>Export</Button>
              <Button size="sm" leadingIcon={<FiUpload />} disabled={execution.running || picker.picking} onClick={() => fileInput.current?.click()}>Import</Button>
              <input type="file" accept=".json" className={common.hidden} ref={fileInput} onChange={event => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) setDestructive({ type: 'import', file })
              }} />
            </div>
          </Card>
        </section>
        {view === 'elements' && <ElementsPanel elements={workspace.elements} picking={picker.picking} running={execution.running}
          onPick={() => void picker.pick()} onCancel={picker.cancel} onDelete={id => setDestructive({ type: 'element', id })}
          onRename={(id, name) => setWorkspace({ ...workspace, elements: workspace.elements.map(item => item.id === id ? { ...item, name } : item) })}
          onAdd={(locator, action) => addStep(newStep(action, locator.id))} onError={setError} />}
        {view === 'data' && <DataPanel datasets={datasets} running={execution.running}
          onImport={data.save}
          onDelete={id => { void data.remove(id).catch(error => setError(String(error))) }}
          onUse={dataset => addStep({ action: 'import', dataset: dataset.name, into: 'rows' })}
          onOpen={dataset => addStep({ action: 'open_workbook', dataset: dataset.name, workbook: 'book' })} onError={setError} />}
        {view === 'schedules' && <SchedulesPanel workflows={workspace.workflows} elements={workspace.elements} activeId={workflow.id}
          startUrl={/^https?:\/\//i.test(picker.tab?.url ?? '') ? picker.tab!.url! : ''} flush={flush} onError={setError} />}
        {view === 'execution' && <ExecutionPanel execution={execution} />}
      </>}
    </div>
    {captured && workspace && <CaptureDialog locator={captured} elements={workspace.elements} onClose={() => setCaptured(null)} onSave={saveElement} />}
    {confirmation && <Dialog open title="Workflow confirmation" description={confirmation.message}
      onOpenChange={open => { if (!open) confirmation.finish(false) }}
      actions={<><Button onClick={() => confirmation.finish(false)}>Cancel</Button><Button variant="primary" onClick={() => confirmation.finish(true)}>Continue</Button></>} />}
    {destructive && <Dialog open title={destructive.type === 'workflow' ? 'Delete workflow?' : destructive.type === 'element' ? 'Delete element?' : 'Replace workspace?'}
      description={destructive.type === 'element' ? 'Existing steps that reference this element will need a replacement.' :
        destructive.type === 'import' ? 'Importing replaces your current workflows and element repository. Export a backup first if needed.' : 'The selected workflow will be permanently removed from the local workspace.'}
      onOpenChange={open => { if (!open) setDestructive(null) }} actions={<><Button onClick={() => setDestructive(null)}>Cancel</Button>
        <Button variant="destructive" onClick={() => void applyDestructive()}>{destructive.type === 'import' ? 'Replace' : 'Delete'}</Button></>} />}
  </AppShell>
}
