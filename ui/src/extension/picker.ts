import { captureLocator } from './locator'
import type { PickerEvent } from './messages'

const interactive = 'button,a[href],input,textarea,select,[role="button"],[role="link"],[role="checkbox"],[role="combobox"],[contenteditable="true"]'

export class ElementPicker {
  private cleanup: (() => void) | undefined

  stop() {
    this.cleanup?.()
    this.cleanup = undefined
  }

  start(token: string, emit: (event: PickerEvent) => void) {
    this.stop()
    const overlay = document.createElement('div')
    const tip = document.createElement('div')
    Object.assign(overlay.style, {
      position: 'fixed', pointerEvents: 'none', zIndex: '2147483647',
      border: '2px solid #436bff', background: 'rgba(67,107,255,.13)',
      boxSizing: 'border-box', borderRadius: '3px', display: 'none',
    })
    Object.assign(tip.style, {
      position: 'fixed', pointerEvents: 'none', zIndex: '2147483647',
      background: '#3155d8', color: '#fff', font: '12px system-ui',
      padding: '4px 8px', borderRadius: '4px', display: 'none',
      maxWidth: '90vw', whiteSpace: 'nowrap', overflow: 'hidden',
    })
    document.documentElement.append(overlay, tip)
    let hovered: Element | null = null
    const getTarget = (event: Event) => {
      const element = event.composedPath().find(item => item instanceof Element) as Element | undefined
      if (!element || element === overlay || element === tip) return null
      return element.closest(interactive) || element
    }
    const highlight = (element: Element | null) => {
      hovered = element
      if (!element || !element.isConnected) {
        overlay.style.display = tip.style.display = 'none'
        return
      }
      const rect = element.getBoundingClientRect()
      Object.assign(overlay.style, {
        display: 'block', left: rect.left + 'px', top: rect.top + 'px',
        width: rect.width + 'px', height: rect.height + 'px',
      })
      tip.textContent = element.localName + (element.id ? '#' + element.id : '') + ' · click to capture · Esc to cancel'
      Object.assign(tip.style, {
        display: 'block', left: Math.max(0, Math.min(rect.left, innerWidth - 220)) + 'px',
        top: Math.max(0, rect.top - 26) + 'px',
      })
    }
    const move = (event: MouseEvent) => highlight(getTarget(event))
    const refresh = () => highlight(hovered)
    const block = (event: Event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    const click = (event: MouseEvent) => {
      block(event)
      const element = getTarget(event)
      if (!element) return
      const locator = captureLocator(element)
      this.stop()
      emit({ kind: 'AUTO_UI_PICKED', token, locator })
    }
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      block(event)
      this.stop()
      emit({ kind: 'AUTO_UI_PICK_CANCELLED', token })
    }
    const blocked = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'contextmenu', 'dblclick']
    window.addEventListener('mousemove', move, true)
    window.addEventListener('click', click, true)
    window.addEventListener('keydown', key, true)
    window.addEventListener('scroll', refresh, true)
    window.addEventListener('resize', refresh)
    for (const name of blocked) window.addEventListener(name, block, true)
    const expiry = setTimeout(() => {
      this.stop()
      emit({ kind: 'AUTO_UI_PICK_CANCELLED', token })
    }, 120000)
    this.cleanup = () => {
      clearTimeout(expiry)
      overlay.remove()
      tip.remove()
      window.removeEventListener('mousemove', move, true)
      window.removeEventListener('click', click, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('scroll', refresh, true)
      window.removeEventListener('resize', refresh)
      for (const name of blocked) window.removeEventListener(name, block, true)
    }
  }
}
