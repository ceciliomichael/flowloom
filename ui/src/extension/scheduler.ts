import { listSchedules, nextOccurrence, saveSchedules, validateSchedule, type Schedule } from '../storage/schedules'
import { loadWorkspace } from '../storage/workflows'
import { loadDatasets } from '../storage/datasets'
import { planSites, requireSites } from './browser'
import { isRunning, recordSkipped, startRun } from './runner'

const prefix = 'auto-ui-schedule:'
let queue: Promise<unknown> = Promise.resolve()
function serialize<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task, task)
  queue = result.catch(() => undefined)
  return result
}

async function arm(schedule: Schedule) {
  const name = prefix + schedule.id
  if (!schedule.enabled || schedule.nextAt === null) {
    await chrome.alarms.clear(name)
    return
  }
  const alarm = await chrome.alarms.get(name)
  if (alarm && Math.abs(alarm.scheduledTime - schedule.nextAt) < 1000) return
  await chrome.alarms.create(name, { when: Math.max(schedule.nextAt, Date.now() + 1000) })
}

export function reconcileSchedules() {
  return serialize(async () => {
    const schedules = await listSchedules()
    const names = new Set(schedules.filter(item => item.enabled && item.nextAt !== null).map(item => prefix + item.id))
    for (const alarm of await chrome.alarms.getAll()) {
      if (alarm.name.startsWith(prefix) && !names.has(alarm.name)) await chrome.alarms.clear(alarm.name)
    }
    for (const schedule of schedules) await arm(schedule)
  })
}

export function putSchedule(input: Schedule) {
  return serialize(async () => {
    const schedule = validateSchedule(input)
    const schedules = await listSchedules()
    const previous = schedules.find(item => item.id === schedule.id)
    if (!previous && schedules.length >= 50) throw new Error('Maximum 50 schedules')
    if (schedule.enabled) {
      const workspace = await loadWorkspace()
      const workflow = workspace.workflows.find(item => item.id === schedule.workflowId)
      if (!workflow || !workflow.steps.length) throw new Error('Save a nonempty workflow first')
      const plan = planSites(workflow.steps, workspace.elements)
      if (plan.confirmation) throw new Error('Remove interactive confirmation steps before scheduling')
      if (plan.browser) {
        if (!schedule.startUrl) throw new Error('Enter an HTTP or HTTPS starting website')
        await requireSites([schedule.startUrl, ...plan.sites])
      }
      const datasets = await loadDatasets()
      for (const name of plan.datasets) {
        if (!datasets.some(item => item.id === name || item.name === name)) throw new Error('Dataset not loaded: ' + name)
      }
    }
    const saved = { ...schedule, lastAt: previous?.lastAt, lastError: previous?.lastError }
    await saveSchedules([...schedules.filter(item => item.id !== saved.id), saved])
    await arm(saved)
    return saved
  })
}

export function deleteSchedule(id: string) {
  return serialize(async () => {
    const schedules = await listSchedules()
    await saveSchedules(schedules.filter(item => item.id !== id))
    await chrome.alarms.clear(prefix + id)
  })
}

export function handleAlarm(name: string) {
  if (!name.startsWith(prefix)) return Promise.resolve()
  return serialize(async () => {
    const id = name.slice(prefix.length)
    const schedules = await listSchedules()
    const schedule = schedules.find(item => item.id === id)
    if (!schedule?.enabled || schedule.nextAt === null) return
    const now = Date.now()
    if (schedule.nextAt > now) {
      await arm(schedule)
      return
    }
    // Claim the occurrence before running. Missed repeats coalesce to one run;
    // interruption cannot replay an already claimed occurrence.
    schedule.lastAt = now
    schedule.lastError = undefined
    schedule.nextAt = nextOccurrence(schedule, now)
    if (schedule.nextAt === null) schedule.enabled = false
    await saveSchedules(schedules)
    await arm(schedule)
    let workflowName = 'Scheduled workflow'
    try {
      const workspace = await loadWorkspace()
      const workflow = workspace.workflows.find(item => item.id === schedule.workflowId)
      if (!workflow) throw new Error('Scheduled workflow was deleted')
      workflowName = workflow.name
      if (!workflow.steps.length) throw new Error('Scheduled workflow is empty')
      if (isRunning()) {
        schedule.lastError = 'Skipped because another workflow is running'
        await recordSkipped(workflow.id, workflow.name, id, schedule.lastError)
      } else {
        await startRun({ workflow, elements: workspace.elements, scheduled: { id, startUrl: schedule.startUrl, closeTab: schedule.closeTab } })
      }
    } catch (error) {
      schedule.lastError = error instanceof Error ? error.message : String(error)
      await recordSkipped(schedule.workflowId, workflowName, id, schedule.lastError, 'failed')
    }
    await saveSchedules(schedules)
  })
}
