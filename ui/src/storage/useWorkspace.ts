import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { newWorkflow } from '../engine/types'
import { loadWorkspace, readWorkspace, saveWorkspace, type WorkspaceState } from './workflows'
import { loadDraft, storeDraft } from './panelSession'

function content(value: WorkspaceState) {
  return JSON.stringify([value.workflows, value.elements], (_, entry) =>
    entry && typeof entry === 'object' && !Array.isArray(entry)
      ? Object.fromEntries(Object.keys(entry).sort().map(key => [key, entry[key]])) : entry)
}

export function useWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null)
  const [savedWorkspace, setSavedWorkspace] = useState<WorkspaceState | null>(null)
  const [saveStatus, setSaveStatus] = useState<{ workspace: WorkspaceState; message: string } | null>(null)
  const [loadError, setLoadError] = useState('')
  const [draftError, setDraftError] = useState('')
  const queue = useRef(Promise.resolve())

  useEffect(() => {
    let active = true
    void (async () => {
      const saved = await loadWorkspace()
      let draft = saved
      try {
        const recovered = await loadDraft()
        if (recovered && Array.isArray(recovered.workflows) && Array.isArray(recovered.elements)) draft = recovered
      } catch (error) {
        if (active) setDraftError('Unable to restore session draft: ' + String(error))
      }
      if (!active) return
      setSavedWorkspace(saved)
      if (!draft.workflows.length) {
        const workflow = newWorkflow()
        draft = { ...draft, workflows: [workflow], activeId: workflow.id }
      }
      setWorkspace(draft)
    })().catch(error => { if (active) setLoadError(String(error)) })
    return () => { active = false }
  }, [])

  useLayoutEffect(() => {
    if (!workspace) return
    void storeDraft(workspace).then(() => setDraftError(''))
      .catch(error => setDraftError('Unable to retain session draft. Save before closing: ' + String(error)))
  }, [workspace])

  const save = useCallback(() => {
    if (!workspace) return
    const value = workspace
    let validated: WorkspaceState
    try {
      validated = readWorkspace(value)
    } catch (error) {
      setSaveStatus({ workspace: value, message: 'Unsaved · ' + (error instanceof Error ? error.message : String(error)) })
      return
    }
    setSaveStatus({ workspace: value, message: 'Saving…' })
    const task = queue.current.catch(() => undefined).then(() => saveWorkspace(validated))
    queue.current = task
    void task.then(() => {
      setSavedWorkspace(validated)
      setSaveStatus({ workspace: value, message: 'Saved' })
    }).catch(error => setSaveStatus({ workspace: value, message: 'Save failed · ' + String(error) }))
  }, [workspace])

  const dirty = useMemo(() => Boolean(workspace && (!savedWorkspace || content(workspace) !== content(savedWorkspace))), [workspace, savedWorkspace])
  const saveState = !workspace ? 'Loading' : saveStatus?.workspace === workspace ? saveStatus.message : dirty ? 'Unsaved' : 'Saved'
  return { workspace, setWorkspace, savedWorkspace, saveState, dirty, loadError, draftError, save }
}
