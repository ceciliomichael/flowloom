import { runWorkflow, type ExecutionAdapter } from '../engine/interpreter'
import { validateSteps } from '../engine/parser'
import type { DataValue, Locator, RunLog, Variables, Workflow } from '../engine/types'
import { datasetBlob } from '../features/datasets/files'
import { loadDatasets } from '../storage/datasets'
import { emptyRun, listRuns, saveRun, trimRuns, type RunRecord, type RunState } from '../storage/runs'
import { browserCommand, getCurrentUrl, interact, manualStartHint, manualStartSite, navigate, planSites, pressFocused, requireSites, scrollPage, typeText } from './browser'
import { downloadBlob } from './downloads'

export interface RunRequest {
  workflow: Workflow
  elements: Locator[]
  tabId?: number
  scheduled?: { id: string; startUrl: string; closeTab: boolean }
}

interface ActiveRun {
  record: RunRecord
  controller: AbortController
  paused: boolean
  allowance: number
  wake?: () => void
  confirmation?: { id: string; message: string; finish: (accepted: boolean) => void }
}
let active: ActiveRun | undefined
let latest: RunRecord | undefined
const sizeCache = new WeakMap<object, number>()

function boundedSize(value: DataValue, limit = 100001): number {
  if (typeof value === 'string') return Math.min(limit, value.length * 2 + 2)
  if (value === null || typeof value !== 'object') return 16
  const cached = sizeCache.get(value)
  if (cached !== undefined) return Math.min(limit, cached)
  let size = 2
  for (const key of Object.keys(value)) {
    size += key.length * 2 + 4 + boundedSize((value as Record<string, DataValue>)[key], limit - size)
    if (size >= limit) {
      if (limit === 100001) sizeCache.set(value, limit)
      return limit
    }
  }
  sizeCache.set(value, size)
  return size
}

function previewVariables(variables: Variables): Variables {
  const result: Variables = {}
  let remaining = 250000
  for (const [key, value] of Object.entries(variables)) {
    const size = boundedSize(value)
    if (size > remaining || size > 100000) result[key] = '[Large value omitted from run history; available to workflow actions]'
    else { result[key] = value; remaining -= size }
  }
  return result
}

function addLog(run: ActiveRun, level: RunLog['level'], message: string) {
  run.record.logs = [...run.record.logs.slice(-999), { time: new Date().toISOString(), level, message }]
}

export function isRunning() { return Boolean(active) }

export async function recoverInterruptedRuns() {
  for (const run of await listRuns()) {
    if (run.status !== 'running' && run.status !== 'paused') continue
    run.status = 'interrupted'
    run.endedAt = Date.now()
    run.logs = [...run.logs.slice(-999), { time: new Date().toISOString(), level: 'error',
      message: 'Chrome interrupted execution. Review any completed writes before running again.' }]
    await saveRun(run)
  }
  await trimRuns()
  latest = (await listRuns())[0]
}

export async function getRunState(): Promise<RunState> {
  const run = active?.record ?? latest
  if (!run) return emptyRun
  const { id, status, runName, logs, variables, activePath } = run
  const confirmation = active?.confirmation
  return { id, status, runName, logs, variables, activePath,
    ...(confirmation ? { confirmation: { id: confirmation.id, message: confirmation.message } } : {}) }
}

export async function recordSkipped(workflowId: string, name: string, scheduleId: string, message: string, status: 'skipped' | 'failed' = 'skipped') {
  const time = Date.now()
  const record: RunRecord = { id: crypto.randomUUID(), workflowId, runName: name, scheduleId, startedAt: time, endedAt: time,
    status, activePath: '', variables: {}, logs: [{ time: new Date(time).toISOString(), level: status === 'failed' ? 'error' : 'info', message }] }
  await saveRun(record)
  if (!latest || record.startedAt >= latest.startedAt) latest = record
  await trimRuns()
}

async function gate(run: ActiveRun) {
  const signal = run.controller.signal
  while (run.paused && run.allowance <= 0) {
    signal.throwIfAborted()
    await new Promise<void>(resolve => {
      const finish = () => {
        signal.removeEventListener('abort', finish)
        run.wake = undefined
        resolve()
      }
      run.wake = finish
      signal.addEventListener('abort', finish, { once: true })
      if (signal.aborted) finish()
    })
  }
  signal.throwIfAborted()
  if (run.paused) run.allowance--
}

async function requestConfirmation(run: ActiveRun, message: string): Promise<boolean> {
  if (run.record.scheduleId) throw new Error('Scheduled workflows cannot request interactive confirmation')
  const signal = run.controller.signal
  signal.throwIfAborted()
  return new Promise(resolve => {
    const id = crypto.randomUUID()
    const finish = (accepted: boolean) => {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      if (run.confirmation?.id === id) run.confirmation = undefined
      resolve(accepted)
    }
    const abort = () => finish(false)
    const timer = setTimeout(() => finish(false), 120000)
    run.confirmation = { id, message, finish }
    signal.addEventListener('abort', abort, { once: true })
  })
}

export async function startRun(request: RunRequest): Promise<string> {
  if (active) throw new Error('Another workflow is already running')
  const steps = validateSteps(request.workflow.steps)
  const plan = planSites(steps, request.elements)
  if (request.scheduled && plan.confirmation) throw new Error('Remove interactive confirmation steps before scheduling')
  const record: RunRecord = {
    id: crypto.randomUUID(), workflowId: request.workflow.id, runName: request.workflow.name, status: 'running',
    startedAt: Date.now(), activePath: '', logs: [], variables: {},
    ...(request.scheduled ? { scheduleId: request.scheduled.id } : {}),
  }
  const run: ActiveRun = { record, controller: new AbortController(), paused: false, allowance: 0 }
  active = run
  addLog(run, 'info', 'Started ' + request.workflow.name)
  try { await saveRun(record); latest = record }
  catch (error) { active = undefined; throw error }
  // The request is acknowledged quickly. Execution belongs to the worker, not the panel.
  void execute(run, { ...request, workflow: { ...request.workflow, steps } }, plan)
  return record.id
}

async function execute(run: ActiveRun, request: RunRequest, plan: ReturnType<typeof planSites>) {
  const signal = run.controller.signal
  const record = run.record
  let tabId: number | undefined
  // Reset Chrome's idle timer only during actual work, including a paused run.
  const keepAlive = setInterval(() => { void chrome.runtime.getPlatformInfo().catch(() => {}) }, 20000)
  try {
    const datasets = await loadDatasets()
    for (const name of plan.datasets) {
      if (!datasets.some(dataset => dataset.id === name || dataset.name === name)) throw new Error('Dataset not loaded: ' + name)
    }
    signal.throwIfAborted()
    if (request.scheduled) {
      if (plan.browser) {
        await requireSites([request.scheduled.startUrl, ...plan.sites])
        signal.throwIfAborted()
        const tab = await chrome.tabs.create({ active: false, url: 'about:blank' })
        tabId = tab.id
        if (tabId === undefined) throw new Error('Could not create automation tab')
        record.tabId = tabId
        record.ownsTab = true
        await saveRun(record)
        await chrome.tabs.update(tabId, { autoDiscardable: false })
        await navigate(tabId, request.scheduled.startUrl, signal)
      }
    } else {
      if (request.tabId === undefined) throw new Error(manualStartHint)
      const tab = await chrome.tabs.get(request.tabId)
      const startSite = manualStartSite(request.workflow.steps, tab)
      if (!startSite) throw new Error(manualStartHint)
      if (plan.browser) {
        await requireSites([startSite, ...plan.sites])
        tabId = request.tabId
        record.tabId = tabId
        await saveRun(record)
      }
    }
    const targetTab = () => {
      if (tabId === undefined) throw new Error('No target browser tab')
      return tabId
    }
    const adapter: ExecutionAdapter = {
      navigate: (url, runSignal) => navigate(targetTab(), url, runSignal),
      getCurrentUrl: (runSignal, timeout) => getCurrentUrl(targetTab(), runSignal, timeout),
      browserCommand: (action, runSignal) => browserCommand(targetTab(), action, runSignal),
      pressFocused: (key, runSignal) => pressFocused(targetTab(), key, runSignal),
      typeText: (text, runSignal) => typeText(targetTab(), text, runSignal),
      scrollPage: (pixels, runSignal) => scrollPage(targetTab(), pixels, runSignal),
      interact: (step, locator, value, runSignal) => interact(targetTab(), step, locator, value, runSignal),
      confirm: message => requestConfirmation(run, message),
      exportData: async (value, filename, format) => {
        const blob = await datasetBlob(value, format)
        await downloadBlob(blob, filename, format, signal)
      },
      exportWorkbook: (blob, filename, format) => downloadBlob(blob, filename, format, signal),
    }
    const result = await runWorkflow({
      workflow: request.workflow, elements: request.elements, datasets, adapter, signal,
      onLog: log => { record.logs = [...record.logs.slice(-999), log] },
      onStep: (path, variables) => { record.activePath = path; record.variables = previewVariables(variables) },
      beforeStep: async () => {
        await gate(run)
        // A durable checkpoint before each action; never replay a partially completed write.
        await saveRun(record)
        signal.throwIfAborted()
      },
    })
    record.variables = previewVariables(result)
    record.status = 'completed'
    addLog(run, 'success', 'Workflow completed')
  } catch (error) {
    record.status = signal.aborted ? 'stopped' : 'failed'
    addLog(run, signal.aborted ? 'info' : 'error', signal.aborted ? 'Workflow stopped' : error instanceof Error ? error.message : String(error))
  } finally {
    clearInterval(keepAlive)
    run.confirmation?.finish(false)
    record.activePath = ''
    record.endedAt = Date.now()
    if (record.ownsTab && request.scheduled?.closeTab && tabId !== undefined) {
      try { await chrome.tabs.remove(tabId) }
      catch { addLog(run, 'info', 'Automation tab was already closed or unavailable') }
    } else if (record.ownsTab && tabId !== undefined) {
      await chrome.tabs.update(tabId, { autoDiscardable: true }).catch(() => {})
    }
    try { await saveRun(record); await trimRuns() }
    catch (error) { console.error('Flowloom could not save final run state:', error) }
    finally { if (active === run) active = undefined }
  }
}

export async function controlRun(id: string, action: 'pause' | 'resume' | 'step' | 'stop', confirmationId?: string, accepted?: boolean) {
  const run = active
  if (!run || run.record.id !== id) return
  if (confirmationId) {
    if (run.confirmation?.id === confirmationId) run.confirmation.finish(accepted === true)
    return
  }
  if (action === 'stop') {
    run.controller.abort(new Error('Stopped by user'))
    run.wake?.()
    return
  }
  if (action === 'pause') {
    run.paused = true
    run.allowance = 0
    run.record.status = 'paused'
  } else if (action === 'resume') {
    run.paused = false
    run.allowance = 0
    run.record.status = 'running'
    run.wake?.()
  } else if (action === 'step' && run.paused) {
    run.allowance = 1
    run.wake?.()
  }
  await saveRun(run.record)
}
