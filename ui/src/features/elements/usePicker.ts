import { useCallback, useEffect, useRef, useState } from 'react'
import { activeTab, grantSites, isExtension, startPicker, stopPicker } from '../../extension/browser'
import type { PickerEvent } from '../../extension/messages'
import type { Interaction, Locator } from '../../engine/types'

export interface StepPick {
  workflowId: string
  step: Interaction
}

interface Session {
  token: string
  tabId: number
  frames: number[]
  assignment?: StepPick
}

export function usePicker(onCapture: (locator: Locator, assignment?: StepPick) => void, onError: (message: string) => void) {
  const [tab, setTab] = useState<chrome.tabs.Tab | null>(null)
  const [picking, setPicking] = useState(false)
  const session = useRef<Session | null>(null)
  const callbacks = useRef({ onCapture, onError })
  useEffect(() => {
    callbacks.current = { onCapture, onError }
  }, [onCapture, onError])

  const cancel = useCallback(() => {
    const current = session.current
    session.current = null
    setPicking(false)
    if (current) void stopPicker(current.tabId, current.frames)
  }, [])

  useEffect(() => {
    if (!isExtension()) return
    let mounted = true
    const refresh = () => {
      void activeTab().then(next => {
        if (!mounted) return
        if (session.current && session.current.tabId !== next?.id) cancel()
        setTab(next)
      }).catch(error => callbacks.current.onError(String(error)))
    }
    const updated = (id: number, change: { url?: string; status?: string }) => {
      if (id === session.current?.tabId && (change.url || change.status === 'loading')) cancel()
      if (change.url || change.status === 'complete') refresh()
    }
    const onMessage = (message: PickerEvent, sender: chrome.runtime.MessageSender) => {
      const current = session.current
      if (!current || sender.id !== chrome.runtime.id || sender.tab?.id !== current.tabId || message?.token !== current.token) return
      if (message.kind === 'AUTO_UI_PICKED') {
        cancel()
        callbacks.current.onCapture(message.locator, current.assignment)
      } else if (message.kind === 'AUTO_UI_PICK_CANCELLED') cancel()
    }
    refresh()
    chrome.tabs.onActivated.addListener(refresh)
    chrome.tabs.onUpdated.addListener(updated)
    chrome.tabs.onRemoved.addListener(refresh)
    chrome.windows.onFocusChanged.addListener(refresh)
    chrome.runtime.onMessage.addListener(onMessage)
    return () => {
      mounted = false
      const current = session.current
      session.current = null
      if (current) void stopPicker(current.tabId, current.frames)
      chrome.tabs.onActivated.removeListener(refresh)
      chrome.tabs.onUpdated.removeListener(updated)
      chrome.tabs.onRemoved.removeListener(refresh)
      chrome.windows.onFocusChanged.removeListener(refresh)
      chrome.runtime.onMessage.removeListener(onMessage)
    }
  }, [cancel])

  async function pick(assignment?: StepPick) {
    if (session.current) return
    if (!tab?.id || !tab.url) {
      callbacks.current.onError('Open an HTTP or HTTPS page in Chrome, then open Flowloom from the extension toolbar.')
      return
    }
    const current: Session = { token: crypto.randomUUID(), tabId: tab.id, frames: [], assignment }
    session.current = current
    setPicking(true)
    try {
      await grantSites([tab.url])
      if (session.current !== current) return
      const frames = await startPicker(current.tabId, current.token)
      current.frames = frames
      if (session.current !== current) void stopPicker(current.tabId, frames)
    } catch (error) {
      if (session.current !== current) return
      cancel()
      callbacks.current.onError(error instanceof Error ? error.message : String(error))
    }
  }
  return { tab, picking, pick, cancel }
}
