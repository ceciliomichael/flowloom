import type { DataValue, Interaction, Locator } from '../engine/types'

export type ContentRequest =
  | { kind: 'AUTO_UI_PICK_START'; token: string }
  | { kind: 'AUTO_UI_PICK_STOP' }
  | { kind: 'AUTO_UI_INTERACT'; step: Interaction; locator: Locator; value: DataValue }

export type PickerEvent =
  | { kind: 'AUTO_UI_PICKED'; token: string; locator: Locator }
  | { kind: 'AUTO_UI_PICK_CANCELLED'; token: string }

export type ContentResponse =
  | { ok: true; value: DataValue }
  | { ok: false; error: string; missing?: boolean }
