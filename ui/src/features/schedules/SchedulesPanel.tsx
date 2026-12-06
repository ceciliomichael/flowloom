import { useState } from 'react'
import { FiCalendar, FiPlus } from 'react-icons/fi'
import { Button } from '../../components/ui/components/button/Button'
import { Card } from '../../components/ui/components/card/Card'
import { Badge } from '../../components/ui/components/badge/Badge'
import { Dialog } from '../../components/ui/components/dialog/Dialog'
import { EmptyState } from '../../components/ui/components/empty-state/EmptyState'
import { isExtension, grantSites, planSites } from '../../extension/browser'
import type { Locator, Workflow } from '../../engine/types'
import { frequencyOptions, type Schedule } from '../../storage/schedules'
import { validateSteps } from '../../engine/parser'
import { ScheduleDialog } from './ScheduleDialog'
import { useSchedules } from './useSchedules'
import common from '../../components/AppShell.module.css'

export function SchedulesPanel({ workflows, elements, activeId, startUrl, unsaved, onError }: {
  workflows: Workflow[]; elements: Locator[]; activeId: string; startUrl: string; unsaved: boolean; onError: (message: string) => void
}) {
  const { schedules, runs, save, remove } = useSchedules(onError)
  const [editing, setEditing] = useState<Schedule | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Schedule | null>(null)
  const [busy, setBusy] = useState(false)
  async function persist(schedule: Schedule) {
    if (schedule.enabled) {
      const workflow = workflows.find(item => item.id === schedule.workflowId)
      if (!workflow?.steps.length) throw new Error('Choose a nonempty workflow')
      const plan = planSites(validateSteps(workflow.steps), elements)
      if (plan.confirmation) throw new Error('Remove interactive confirmation steps before scheduling')
      if (plan.browser) {
        if (!schedule.startUrl) throw new Error('Enter the starting website')
        // Request permission inside the button's user gesture, before storage I/O.
        await grantSites([schedule.startUrl, ...plan.sites])
      }
    }
    await save(schedule)
  }

  async function changeEnabled(schedule: Schedule) {
    setBusy(true)
    try { await persist({ ...schedule, enabled: !schedule.enabled }) }
    catch (error) { onError(error instanceof Error ? error.message : String(error)) }
    finally { setBusy(false) }
  }
  if (!isExtension()) return <Card className={common.card}><EmptyState icon={<FiCalendar size={28} />} title="Schedules require Chrome" description="Load the built extension to schedule background workflows." /></Card>
  return <div className={common.stack}>
    <div className={common.row + ' ' + common.between}><h2 className={common.sectionTitle}>Schedules</h2>
      <Button size="sm" variant="primary" leadingIcon={<FiPlus />} disabled={busy || !workflows.length} onClick={() => setEditing('new')}>New schedule</Button>
    </div>
    <p className={common.muted}>Schedules run saved workflows in the background, using the latest saved workbook snapshots. Review results in Run log.</p>
    {unsaved && <p className={common.muted}>Unsaved workflow changes are excluded. Press Ctrl + S to update the saved workflows.</p>}
    {!schedules.length && <Card className={common.card}><EmptyState icon={<FiCalendar size={28} />} title="No schedules yet" description="Choose a workflow and configure when it runs." /></Card>}
    {schedules.map(schedule => <Card key={schedule.id} className={common.card}>
      <div className={common.row}><div className={common.grow}><strong>{workflows.find(item => item.id === schedule.workflowId)?.name ?? 'Missing workflow'}</strong>
        <p className={common.muted}>{frequencyOptions.find(item => item.value === schedule.frequency)?.label}{schedule.frequency === 'interval' ? ' · ' + schedule.intervalMinutes + ' min' : ''}</p></div>
        <Badge tone={schedule.enabled ? 'success' : 'neutral'}>{schedule.enabled ? 'Enabled' : 'Disabled'}</Badge>
      </div>
      <p className={common.muted}>Next: {schedule.nextAt === null ? 'Not scheduled' : new Date(schedule.nextAt).toLocaleString()}</p>
      {schedule.lastAt && <p className={common.muted}>Last trigger: {new Date(schedule.lastAt).toLocaleString()}</p>}
      {runs.some(run => run.scheduleId === schedule.id) && <p className={common.muted}>Last run: {runs.find(run => run.scheduleId === schedule.id)?.status}</p>}
      {schedule.lastError && <p className={common.danger}>{schedule.lastError}</p>}
      {schedule.startUrl && <p className={common.muted + ' ' + common.truncate}>{schedule.startUrl}</p>}
      <div className={common.row + ' ' + common.wrap}>
        <Button size="sm" disabled={busy} onClick={() => setEditing(schedule)}>Edit</Button>
        <Button size="sm" disabled={busy} onClick={() => void changeEnabled(schedule)}>{schedule.enabled ? 'Disable' : 'Enable'}</Button>
        <Button size="sm" variant="destructive" disabled={busy} onClick={() => setDeleting(schedule)}>Delete</Button>
      </div>
    </Card>)}
    {editing && <ScheduleDialog schedule={editing === 'new' ? undefined : editing} workflows={workflows} activeId={activeId} startUrl={startUrl}
      onClose={() => setEditing(null)} onSave={persist} />}
    {deleting && <Dialog open title="Delete schedule?" description="This removes future scheduled executions. It does not cancel an already running workflow."
      onOpenChange={open => { if (!open) setDeleting(null) }}
      actions={<><Button onClick={() => setDeleting(null)}>Cancel</Button><Button variant="destructive" onClick={() => {
        const id = deleting.id
        setDeleting(null)
        void remove(id).catch(error => onError(String(error)))
      }}>Delete</Button></>} />}
  </div>
}
