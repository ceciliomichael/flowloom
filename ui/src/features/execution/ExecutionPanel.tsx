import { useEffect, useRef, useState } from 'react'
import { FiActivity, FiCheckCircle, FiClock, FiPause, FiPlay, FiSkipForward, FiSquare, FiXCircle } from 'react-icons/fi'
import { Button } from '../../components/ui/components/button/Button'
import { Card } from '../../components/ui/components/card/Card'
import { Badge } from '../../components/ui/components/badge/Badge'
import { CodeBlock } from '../../components/ui/components/markdown/code/CodeBlock'
import { EmptyState } from '../../components/ui/components/empty-state/EmptyState'
import { display } from '../../engine/expressions'
import type { DataValue } from '../../engine/types'
import type { useExecution } from './useExecution'
import { listRuns, type RunRecord } from '../../storage/runs'
import { isExtension } from '../../extension/browser'
import common from '../../components/AppShell.module.css'
import s from './ExecutionPanel.module.css'

function summary(value: DataValue) {
  if (Array.isArray(value)) return value.length.toLocaleString() + ' items'
  if (value !== null && typeof value === 'object') return Object.keys(value).length + ' properties'
  return display(value)
}

export function ExecutionPanel({ execution }: { execution: ReturnType<typeof useExecution> }) {
  const [history, setHistory] = useState<RunRecord[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [historyError, setHistoryError] = useState('')
  useEffect(() => {
    if (!isExtension()) return
    let mounted = true
    void listRuns().then(records => { if (mounted) setHistory(records) })
      .catch(error => { if (mounted) setHistoryError(String(error)) })
    return () => { mounted = false }
  }, [execution.status, execution.id])
  const selected = history.find(run => run.id === selectedId)
  const { status, logs, variables, runName, activePath } = selected ?? execution
  const running = !selected && execution.running
  const logEnd = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState('')
  useEffect(() => { logEnd.current?.scrollIntoView({ block: 'nearest' }) }, [logs])
  const tone = status === 'failed' || status === 'interrupted' ? 'danger' : status === 'completed' || status === 'running' ? 'success' : status === 'paused' ? 'warning' : 'neutral'
  return <div className={common.stack}>
    <div className={common.row + ' ' + common.between}><h2 className={common.sectionTitle}>Execution</h2><Badge tone={tone}>{status}</Badge></div>
    {selected && <Button onClick={() => setSelectedId('')} size="sm">Return to latest run</Button>}
    {status === 'idle' ? <Card className={common.card}><EmptyState icon={<FiActivity size={28} />} title="No runs yet"
      description="Run a workflow to inspect each action, runtime variables and errors." /></Card> : <>
      <Card className={common.card}>
        <strong>{runName}</strong>
        <p className={common.muted}>{activePath ? 'Current step: ' + activePath : status === 'completed' ? 'All actions finished' : status}</p>
        {running && <div className={common.row + ' ' + common.wrap}>
          <Button size="sm" leadingIcon={status === 'paused' ? <FiPlay /> : <FiPause />} onClick={status === 'paused' ? execution.resume : execution.pause}>
            {status === 'paused' ? 'Resume' : 'Pause'}</Button>
          <Button size="sm" leadingIcon={<FiSkipForward />} disabled={status !== 'paused'} onClick={execution.step}>Step</Button>
          <Button size="sm" variant="destructive" leadingIcon={<FiSquare />} onClick={execution.stop}>Stop</Button>
        </div>}
        {status === 'paused' && <p className={common.muted}>Pauses before the next action. An action already in progress may finish.</p>}
      </Card>
      <Card className={common.card}>
        <div className={common.row + ' ' + common.between}><h3 className={common.smallTitle}>Run log</h3><span className={common.muted}>{logs.length} entries</span></div>
        <div className={s.logs} role="log" aria-label="Workflow execution log">
          {logs.map((entry, index) => <div className={s.entry} key={index}>
            {entry.level === 'success' ? <FiCheckCircle className={common.success} /> : entry.level === 'error' ? <FiXCircle className={common.danger} /> : <FiClock />}
            <time>{new Date(entry.time).toLocaleTimeString([], { hour12: false })}</time>
            <span className={entry.level === 'error' ? common.danger : ''}>{entry.message}</span>
          </div>)}
          <div ref={logEnd} />
        </div>
        <p className={common.muted}>The most recent 1,000 entries per run are retained locally. Large variable values may be summarized.</p>
      </Card>
      <Card className={common.card}>
        <h3 className={common.smallTitle}>Runtime variables</h3>
        {!Object.keys(variables).length && <p className={common.muted}>No variables assigned.</p>}
        {Object.entries(variables).map(([name, value]) => <div key={name} className={s.variable}>
          <button className={s.variableButton} type="button" onClick={() => setExpanded(expanded === name ? '' : name)}>
            <strong>{name}</strong><span>{summary(value)}</span>
          </button>
          {expanded === name && <CodeBlock className={common.codePreview} code={JSON.stringify(value, null, 2).slice(0, 20000)} language="json" />}
        </div>)}
      </Card>
    </>}
    {historyError && <p className={common.danger}>{historyError}</p>}
    {!!history.length && <Card className={common.card}>
      <h3 className={common.smallTitle}>Run history</h3>
      <p className={common.muted}>Last 50 manual and scheduled executions.</p>
      {history.map(run => <div className={common.row + ' ' + common.between} key={run.id}>
        <div className={common.grow}><strong className={common.truncate}>{run.runName}</strong>
          <p className={common.muted}>{new Date(run.startedAt).toLocaleString()} · {run.scheduleId ? 'Scheduled' : 'Manual'}</p></div>
        <Badge tone={run.status === 'completed' ? 'success' : run.status === 'failed' || run.status === 'interrupted' ? 'danger' : 'neutral'}>{run.status}</Badge>
        <Button size="sm" variant="ghost" onClick={() => setSelectedId(run.id)} disabled={run.status === 'running' || run.status === 'paused'}>View</Button>
      </div>)}
    </Card>}
  </div>
}
