import { useEffect, useRef, useState } from 'react'
import { runWorkflow, type ExecutionAdapter } from '../../engine/interpreter'
import { validateSteps } from '../../engine/parser'
import { isInteraction, type Dataset, type Locator, type RunLog, type Step, type Variables, type Workflow } from '../../engine/types'
import { grantSites, interact, navigate } from '../../extension/browser'
import { exportDataset } from '../datasets/files'

type Status = 'idle' | 'running' | 'paused' | 'completed' | 'stopped' | 'failed'
interface Gate {
  paused: boolean
  allowance: number
  wake?: () => void
}

function planSites(steps: Step[], elements: Locator[]): { browser: boolean; sites: string[] } {
  const sites = new Set<string>()
  let browser = false
  const visit = (list: Step[]) => {
    for (const step of list) {
      if (isInteraction(step)) {
        browser = true
        const locator = elements.find(item => item.id === step.target)
        if (!locator) throw new Error('Unknown captured element: ' + step.target)
        sites.add(locator.origin)
      } else if (step.action === 'navigate') {
        browser = true
        if (typeof step.url === 'string' && /^https?:\/\//i.test(step.url)) sites.add(step.url)
      } else if (step.action === 'if') { visit(step.then); visit(step.else) }
      else if (step.action === 'foreach') visit(step.body)
    }
  }
  visit(steps)
  return { browser, sites: [...sites] }
}

async function waitForGate(gate: Gate, signal: AbortSignal) {
  while (gate.paused && gate.allowance <= 0) {
    signal.throwIfAborted()
    await new Promise<void>(resolve => {
      const finish = () => {
        signal.removeEventListener('abort', finish)
        gate.wake = undefined
        resolve()
      }
      gate.wake = finish
      signal.addEventListener('abort', finish, { once: true })
      if (signal.aborted) finish()
    })
  }
  signal.throwIfAborted()
  if (gate.paused && gate.allowance > 0) gate.allowance--
}

export function useExecution(confirm: (message: string, signal: AbortSignal) => Promise<boolean>) {
  const [status, setStatus] = useState<Status>('idle')
  const [logs, setLogs] = useState<RunLog[]>([])
  const [variables, setVariables] = useState<Variables>({})
  const [activePath, setActivePath] = useState('')
  const [runName, setRunName] = useState('')
  const control = useRef<{ controller: AbortController; gate: Gate } | null>(null)
  const log = (entry: RunLog) => setLogs(previous => [...previous.slice(-999), entry])
  const event = (level: RunLog['level'], message: string) => log({ level, message, time: new Date().toISOString() })
  useEffect(() => () => { control.current?.controller.abort(new Error('Panel closed')) }, [])

  async function run(workflow: Workflow, elements: Locator[], datasets: Dataset[], tab: chrome.tabs.Tab | null) {
    if (control.current) return
    const controller = new AbortController()
    const gate: Gate = { paused: false, allowance: 0 }
    control.current = { controller, gate }
    const signal = controller.signal
    setStatus('running')
    setLogs([])
    setVariables({})
    setActivePath('')
    setRunName(workflow.name)
    try {
      const steps = validateSteps(workflow.steps)
      const plan = planSites(steps, elements)
      if (plan.browser) {
        if (!tab?.id || !tab.url) throw new Error('Open a website before running browser actions')
        // Permission prompt is requested directly from the Run button's user gesture.
        await grantSites([tab.url, ...plan.sites])
      }
      signal.throwIfAborted()
      const tabId = tab?.id
      const adapter: ExecutionAdapter = {
        navigate: (url, runSignal) => {
          if (tabId === undefined) throw new Error('No target browser tab')
          return navigate(tabId, url, runSignal)
        },
        interact: (step, locator, value, runSignal) => {
          if (tabId === undefined) throw new Error('No target browser tab')
          return interact(tabId, step, locator, value, runSignal)
        },
        confirm: message => confirm(message, signal),
        exportData: exportDataset,
      }
      event('info', 'Started ' + workflow.name)
      const result = await runWorkflow({
        workflow: { ...workflow, steps }, elements, datasets, adapter, signal,
        onLog: log,
        onStep: (path, values) => { setActivePath(path); setVariables(values) },
        beforeStep: async () => { await waitForGate(gate, signal) },
      })
      setVariables(result)
      setStatus('completed')
      event('success', 'Workflow completed')
    } catch (error) {
      if (signal.aborted) {
        setStatus('stopped')
        event('info', 'Workflow stopped')
      } else {
        setStatus('failed')
        event('error', error instanceof Error ? error.message : String(error))
      }
    } finally {
      control.current = null
      setActivePath('')
    }
  }

  function pause() {
    const current = control.current
    if (!current) return
    current.gate.paused = true
    current.gate.allowance = 0
    setStatus('paused')
  }
  function resume() {
    const current = control.current
    if (!current) return
    current.gate.paused = false
    current.gate.wake?.()
    setStatus('running')
  }
  function step() {
    const current = control.current
    if (!current?.gate.paused) return
    current.gate.allowance = 1
    current.gate.wake?.()
  }
  function stop() {
    control.current?.controller.abort(new Error('Stopped by user'))
    control.current?.gate.wake?.()
  }
  return { status, running: status === 'running' || status === 'paused', logs, variables, activePath, runName, run, pause, resume, step, stop }
}
