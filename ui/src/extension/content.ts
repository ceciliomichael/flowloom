import { ElementPicker } from './picker'
import { performFocusedKey, performInteraction, performTypeText } from './interactions'
import type { ContentRequest, ContentResponse } from './messages'

const scope = globalThis as typeof globalThis & { __autoUiContentInstalled?: boolean }
if (!scope.__autoUiContentInstalled) {
  scope.__autoUiContentInstalled = true
  const picker = new ElementPicker()
  chrome.runtime.onMessage.addListener((message: ContentRequest, sender, respond: (value: ContentResponse) => void) => {
    if (sender.id !== chrome.runtime.id || !message?.kind) return
    switch (message.kind) {
      case 'AUTO_UI_PICK_START':
        picker.start(message.token, event => { void chrome.runtime.sendMessage(event).catch(() => undefined) })
        respond({ ok: true, value: null })
        break
      case 'AUTO_UI_PICK_STOP':
        picker.stop()
        respond({ ok: true, value: null })
        break
      case 'AUTO_UI_INTERACT':
        respond(performInteraction(message.step, message.locator, message.value))
        break
      case 'AUTO_UI_PRESS_FOCUSED':
        respond(performFocusedKey(message.key))
        break
      case 'AUTO_UI_TYPE_TEXT':
        respond(performTypeText(message.text))
        break
    }
  })
}
