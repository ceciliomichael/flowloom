import { useEffect, useRef, useState } from 'react'
import type { Dataset, Locator, Workflow } from '../../engine/types'
import { validateSteps } from '../../engine/parser'
import { grantSites, isExtension, manualStartHint, manualStartSite, planSites } from '../../extension/browser'
import { runtimeRequest } from '../../extension/messages'
import { emptyRun, type RunState } from '../../storage/runs'
import { usePreviewExecution } from './usePreviewExecution'

export function useExecution(confirm: (message: string, signal: AbortSignal) => Promise<boolean>) {
  const preview = usePreviewExecution(confirm)
  const [state, setState] = useState<RunState>(emptyRun)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const confirmation = useRef<{ id: string; controller: AbortController } | undefined>(undefined)
  const confirmRef = useRef(confirm)
  useEffect(() => { confirmRef.current = confirm }, [confirm])
  const stateRef = useRef(state)
  const startingRef = useRef(false)
  const version = useRef(0)
  const extension = isExtension()

  function update(next: RunState) {
    stateRef.current = next
    setState(next)
  }

  useEffect(() => {
    if (!extension) return
    let mounted = true
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      const currentVersion = version.current
      try {
        const next = await runtimeRequest<RunState>({ kind: 'AUTO_UI_RUNTIME_STATE' })
        if (!mounted || currentVersion !== version.current || startingRef.current) return
        update(next)
        const pending = next.confirmation
        if (confirmation.current && confirmation.current.id !== pending?.id) {
          confirmation.current.controller.abort()
          confirmation.current = undefined
        }
        if (pending && next.id && confirmation.current?.id !== pending.id) {
          const controller = new AbortController()
          confirmation.current = { id: pending.id, controller }
          void confirmRef.current(pending.message, controller.signal).then(accepted => {
            if (controller.signal.aborted) return
            return runtimeRequest({ kind: 'AUTO_UI_RUNTIME_CONTROL', id: next.id!, action: 'resume', confirmationId: pending.id, accepted })
          }).catch(error => { if (mounted) setError(String(error)) })
        }
      } catch (error) { if (mounted) setError(String(error)) }
      finally { if (mounted) timer = setTimeout(() => void poll(), 500) }
    }
    void poll()
    return () => {
      mounted = false
      clearTimeout(timer)
      confirmation.current?.controller.abort()
      confirmation.current = undefined
    }
  }, [extension])

  async function run(workflow: Workflow, elements: Locator[], _datasets: Dataset[], tab: chrome.tabs.Tab | null) {
    if (startingRef.current || stateRef.current.status === 'running' || stateRef.current.status === 'paused') return
    startingRef.current = true
    setStarting(true)
    version.current++
    update({ ...emptyRun, status: 'running', runName: workflow.name })
    try {
      const steps = validateSteps(workflow.steps)
      const startSite = manualStartSite(steps, tab)
      if (!startSite) throw new Error(manualStartHint)
      const plan = planSites(steps, elements)
      if (plan.browser) {
        await grantSites([startSite, ...plan.sites])
      }
      await runtimeRequest<string>({ kind: 'AUTO_UI_RUNTIME_START', workflow: { ...workflow, steps }, elements, tabId: tab?.id })
      update(await runtimeRequest<RunState>({ kind: 'AUTO_UI_RUNTIME_STATE' }))
      setError('')
    } catch (failure) {
      update({ ...emptyRun, runName: workflow.name, status: 'failed', logs: [{ level: 'error', message: failure instanceof Error ? failure.message : String(failure), time: new Date().toISOString() }] })
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      startingRef.current = false
      setStarting(false)
      version.current++
    }
  }

  function control(action: 'pause' | 'resume' | 'step' | 'stop') {
    const id = stateRef.current.id
    if (!id) return
    void runtimeRequest({ kind: 'AUTO_UI_RUNTIME_CONTROL', id, action }).catch(error => setError(String(error)))
  }
  if (!extension) return { ...preview, error: '', id: undefined as string | undefined }
  return { ...state, error, running: starting || state.status === 'running' || state.status === 'paused', run,
    pause: () => control('pause'), resume: () => control('resume'), step: () => control('step'), stop: () => control('stop') }
}
