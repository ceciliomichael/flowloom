import { useCallback, useEffect, useRef, useState } from 'react'
import { newWorkflow } from '../engine/types'
import { loadWorkspace, readWorkspace, saveWorkspace, type WorkspaceState } from './workflows'

export function useWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null)
  const [saveStatus, setSaveStatus] = useState<{ workspace: WorkspaceState; message: string } | null>(null)
  const [loadError, setLoadError] = useState('')
  const queue = useRef(Promise.resolve())
  useEffect(() => {
    let active = true
    void loadWorkspace().then(value => {
      if (!active) return
      if (!value.workflows.length) {
        const workflow = newWorkflow()
        setWorkspace({ ...value, workflows: [workflow], activeId: workflow.id })
      } else setWorkspace(value)
    }).catch(error => { if (active) setLoadError(String(error)) })
    return () => { active = false }
  }, [])
  const persist = useCallback((value: WorkspaceState) => {
    try {
      readWorkspace(value)
    } catch (error) {
      setSaveStatus({ workspace: value, message: 'Unsaved · ' + (error instanceof Error ? error.message : String(error)) })
      return
    }
    setSaveStatus({ workspace: value, message: 'Saving…' })
    queue.current = queue.current.catch(() => undefined).then(() => saveWorkspace(value))
    void queue.current.then(() => setSaveStatus({ workspace: value, message: 'Saved' }))
      .catch(error => setSaveStatus({ workspace: value, message: 'Save failed · ' + String(error) }))
  }, [])
  useEffect(() => {
    if (!workspace) return
    const timeout = setTimeout(() => persist(workspace), 350)
    return () => clearTimeout(timeout)
  }, [workspace, persist])
  const saveState = !workspace ? 'Loading' : saveStatus?.workspace === workspace ? saveStatus.message : 'Unsaved'
  async function flush() {
    if (!workspace) throw new Error('Workspace is unavailable')
    readWorkspace(workspace)
    persist(workspace)
    await queue.current
  }
  return { workspace, setWorkspace, saveState, loadError, flush, save: () => { if (workspace) persist(workspace) } }
}
