import { isExtension } from '../extension/browser'
import { validateSteps } from '../engine/parser'
import type { Locator, Workflow } from '../engine/types'

export interface WorkspaceState {
  workflows: Workflow[]
  elements: Locator[]
  activeId: string | null
}

const key = 'auto-ui-workspace-v1'
const empty: WorkspaceState = { workflows: [], elements: [], activeId: null }

function readLocator(value: unknown): Locator {
  if (!value || typeof value !== 'object') throw new Error('Invalid locator')
  const locator = value as Locator
  for (const property of ['id', 'name', 'origin', 'frameUrl', 'tag', 'role', 'label'] as const) {
    if (typeof locator[property] !== 'string') throw new Error('Invalid locator ' + property)
  }
  if (!/^https?:\/\//.test(locator.origin) || typeof locator.topFrame !== 'boolean' || !Array.isArray(locator.candidates)
    || !locator.id || !locator.tag || !locator.candidates.length) throw new Error('Invalid locator fields')
  for (const candidate of locator.candidates) {
    if (!candidate || !['css', 'text'].includes(candidate.kind) || typeof candidate.value !== 'string' || candidate.value.length > 4000) {
      throw new Error('Invalid locator candidate')
    }
  }
  return locator
}

export function readWorkspace(value: unknown): WorkspaceState {
  if (!value || typeof value !== 'object') return { ...empty }
  const input = value as WorkspaceState
  if (!Array.isArray(input.workflows) || !Array.isArray(input.elements)) throw new Error('Invalid workspace file')
  const workflows = input.workflows.map(workflow => {
    if (!workflow || typeof workflow.id !== 'string' || typeof workflow.name !== 'string') throw new Error('Invalid workflow')
    return { id: workflow.id, name: workflow.name, steps: validateSteps(workflow.steps) }
  })
  const elements = input.elements.map(readLocator)
  if (new Set(workflows.map(item => item.id)).size !== workflows.length || new Set(elements.map(item => item.id)).size !== elements.length) {
    throw new Error('Workspace contains duplicate IDs')
  }
  return { workflows, elements, activeId: workflows.some(item => item.id === input.activeId) ? input.activeId : workflows[0]?.id ?? null }
}

export async function loadWorkspace(): Promise<WorkspaceState> {
  if (isExtension()) {
    const result = await chrome.storage.local.get(key)
    return readWorkspace(result[key])
  }
  const stored = localStorage.getItem(key)
  return stored ? readWorkspace(JSON.parse(stored)) : { ...empty }
}

export async function saveWorkspace(value: WorkspaceState): Promise<void> {
  if (isExtension()) await chrome.storage.local.set({ [key]: value })
  else localStorage.setItem(key, JSON.stringify(value))
}

export function exportWorkspace(value: WorkspaceState): string {
  return JSON.stringify(value, null, 2)
}

export function importWorkspace(source: string): WorkspaceState {
  if (source.length > 5_000_000) throw new Error('Workspace file exceeds 5 MB')
  return readWorkspace(JSON.parse(source))
}
