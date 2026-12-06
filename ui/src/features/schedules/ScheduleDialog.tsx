import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/components/button/Button'
import { DateTimePicker } from '../../components/ui/components/date-time-picker/DateTimePicker'
import { Dialog } from '../../components/ui/components/dialog/Dialog'
import { Dropdown } from '../../components/ui/components/dropdown/Dropdown'
import { Input } from '../../components/ui/components/input/Input'
import { Switch } from '../../components/ui/components/switch/Switch'
import type { Workflow } from '../../engine/types'
import { frequencyOptions, nextOccurrence, validateSchedule, type Frequency, type Schedule } from '../../storage/schedules'
import common from '../../components/AppShell.module.css'

function localDate(time: number) {
  const date = new Date(time)
  const two = (value: number) => String(value).padStart(2, '0')
  return date.getFullYear() + '-' + two(date.getMonth() + 1) + '-' + two(date.getDate()) + 'T' + two(date.getHours()) + ':' + two(date.getMinutes())
}

export function ScheduleDialog({ schedule, workflows, activeId, startUrl, onClose, onSave }: {
  schedule?: Schedule; workflows: Workflow[]; activeId: string; startUrl: string; onClose: () => void; onSave: (schedule: Schedule) => Promise<void>
}) {
  const [draft, setDraft] = useState<Schedule>(() => schedule ?? {
    id: crypto.randomUUID(), workflowId: activeId, enabled: true, frequency: 'daily',
    startAt: Math.ceil((Date.now() + 60000) / 60000) * 60000, intervalMinutes: 60,
    startUrl, closeTab: true, nextAt: null,
  })
  const [date, setDate] = useState<string | null>(localDate(draft.startAt))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const update = (changes: Partial<Schedule>) => setDraft(previous => ({ ...previous, ...changes }))
  let next: number | null = null
  try { next = draft.enabled ? nextOccurrence({ ...draft, startAt: new Date(date ?? '').getTime() }, now) : null } catch { /* Invalid draft; save validates. */ }
  async function save() {
    setBusy(true)
    setError('')
    try {
      const validated = validateSchedule({ ...draft, startAt: new Date(date ?? '').getTime() })
      await onSave(validated)
      onClose()
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setBusy(false) }
  }

  return <Dialog open title={schedule ? 'Edit schedule' : 'Schedule workflow'} description="Run an existing saved workflow independently of the sidebar." onOpenChange={open => { if (!open && !busy) onClose() }}
    actions={<><Button disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy} variant="primary" onClick={() => void save()}>{busy ? 'Saving…' : 'Save schedule'}</Button></>}>
    <div className={common.stack}>
      <div className={common.field}><span>Workflow</span><Dropdown label="Workflow" value={draft.workflowId} options={workflows.map(item => ({ value: item.id, label: item.name }))} onValueChange={workflowId => update({ workflowId })} /></div>
      <div className={common.field}><span>Frequency</span><Dropdown label="Frequency" value={draft.frequency} options={frequencyOptions} onValueChange={frequency => update({ frequency: frequency as Frequency })} /></div>
      <div className={common.field}><span>First scheduled time (local)</span><DateTimePicker label="First scheduled time (local)" size="md" value={date} onValueChange={setDate} disabled={busy} /></div>
      {draft.frequency === 'interval' && <label className={common.field}><span>Interval (minutes)</span><Input type="number" min={1} max={43200} value={String(draft.intervalMinutes)} onValueChange={value => update({ intervalMinutes: Number(value) })} /></label>}
      <label className={common.field}><span>Starting website (required for browser actions)</span><Input placeholder="https://example.com/users" value={draft.startUrl} onValueChange={startUrl => update({ startUrl })} /></label>
      <Switch label="Close dedicated tab after the run" checked={draft.closeTab} onCheckedChange={closeTab => update({ closeTab })} />
      <Switch label="Enabled" checked={draft.enabled} onCheckedChange={enabled => update({ enabled })} />
      <p className={common.muted}>{next ? 'Next execution: ' + new Date(next).toLocaleString() : 'No future execution until enabled with a valid time.'}</p>
      <p className={common.muted}>Chrome must be running. Browser workflows use a new inactive tab and your existing login session. Missed occurrences coalesce; overlapping runs are skipped. Interactive confirmation is not supported in schedules.</p>
      {error && <p role="alert" className={common.danger}>{error}</p>}
    </div>
  </Dialog>
}
