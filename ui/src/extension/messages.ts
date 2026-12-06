import type { DataValue, Interaction, Locator, Workflow } from '../engine/types'
import type { Schedule } from '../storage/schedules'

export type RuntimeRequest =
  | { kind: 'AUTO_UI_RUNTIME_STATE' }
  | { kind: 'AUTO_UI_RUNTIME_START'; workflow: Workflow; elements: Locator[]; tabId?: number }
  | { kind: 'AUTO_UI_RUNTIME_CONTROL'; id: string; action: 'pause' | 'resume' | 'step' | 'stop'; confirmationId?: string; accepted?: boolean }
  | { kind: 'AUTO_UI_RUNTIME_SCHEDULES' }
  | { kind: 'AUTO_UI_RUNTIME_SCHEDULE_SAVE'; schedule: Schedule }
  | { kind: 'AUTO_UI_RUNTIME_SCHEDULE_DELETE'; id: string }

export async function runtimeRequest<T>(request: RuntimeRequest): Promise<T> {
  const response = await chrome.runtime.sendMessage(request) as { ok: true; value: T } | { ok: false; error: string } | undefined
  if (!response) throw new Error('Flowloom background is unavailable')
  if (!response.ok) throw new Error(response.error)
  return response.value
}

export type ContentRequest =
  | { kind: 'AUTO_UI_PICK_START'; token: string }
  | { kind: 'AUTO_UI_PICK_STOP' }
  | { kind: 'AUTO_UI_PRESS_FOCUSED'; key: string }
  | { kind: 'AUTO_UI_TYPE_TEXT'; text: string }
  | { kind: 'AUTO_UI_INTERACT'; step: Interaction; locator: Locator; value: DataValue }

export type PickerEvent =
  | { kind: 'AUTO_UI_PICKED'; token: string; locator: Locator }
  | { kind: 'AUTO_UI_PICK_CANCELLED'; token: string }

export type ContentResponse =
  | { ok: true; value: DataValue }
  | { ok: false; error: string; missing?: boolean }
