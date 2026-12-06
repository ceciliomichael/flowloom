import { useEffect, useLayoutEffect, useState } from 'react'
import type { View } from '../components/AppShell'
import { isExtension } from '../extension/browser'
import type { WorkspaceState } from './workflows'

const draftKey = 'flowloom-session-draft'
const panelKey = 'flowloom-session-panel'

export interface EditorSession {
  mode: 'visual' | 'script'
  script?: { source: string; canonical: string; error: string }
  expanded: string[]
  collapsed: string[]
  visibleElse: string[]
}

export interface PanelSession {
  view: View
  editors: Record<string, EditorSession>
  scroll: Partial<Record<View, number>>
}

export const defaultEditor: EditorSession = {
  mode: 'visual', expanded: [], collapsed: [], visibleElse: [],
}

const defaultPanel: PanelSession = { view: 'workflows', editors: {}, scroll: {} }

async function read<T>(key: string): Promise<T | undefined> {
  if (isExtension()) return (await chrome.storage.session.get(key))[key] as T | undefined
  const value = sessionStorage.getItem(key)
  return value ? JSON.parse(value) as T : undefined
}

async function write(key: string, value: unknown) {
  if (isExtension()) await chrome.storage.session.set({ [key]: value })
  else sessionStorage.setItem(key, JSON.stringify(value))
}

// Session drafts intentionally include incomplete visual edits. Validation is
// performed before explicit permanent saving, not when restoring a draft.
export const loadDraft = () => read<WorkspaceState>(draftKey)
export const storeDraft = (workspace: WorkspaceState) => write(draftKey, workspace)

export function usePanelSession() {
  const [panel, setPanel] = useState<PanelSession | null>(null)
  const [sessionError, setSessionError] = useState('')
  useEffect(() => {
    let active = true
    void read<PanelSession>(panelKey).then(value => {
      if (!active) return
      const view = value?.view
      setPanel({
        view: view && ['workflows', 'elements', 'data', 'schedules', 'execution'].includes(view) ? view : 'workflows',
        editors: value?.editors ?? {},
        scroll: value?.scroll ?? {},
      })
    }).catch(error => {
      if (!active) return
      setPanel(defaultPanel)
      setSessionError('Unable to restore panel state: ' + String(error))
    })
    return () => { active = false }
  }, [])
  useLayoutEffect(() => {
    if (!panel) return
    void write(panelKey, panel).catch(error => setSessionError('Unable to retain panel state: ' + String(error)))
  }, [panel])
  return { panel, setPanel, sessionError }
}
