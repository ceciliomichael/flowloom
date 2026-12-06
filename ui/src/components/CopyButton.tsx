import { useEffect, useRef, useState } from 'react'
import { FiCheck, FiClipboard } from 'react-icons/fi'
import { Button, IconButton, type ButtonProps } from './ui/components/button/Button'
import { Tooltip } from './ui/components/tooltip/Tooltip'
import common from './AppShell.module.css'

export function CopyButton({ text, label = 'Copy', iconOnly = false, variant = 'ghost', onError }: {
  text: string
  label?: string
  iconOnly?: boolean
  variant?: ButtonProps['variant']
  onError: (message: string) => void
}) {
  const [copiedText, setCopiedText] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const mounted = useRef(false)
  const copied = copiedText === text

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
    }
  }, [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      if (!mounted.current) return
      clearTimeout(timer.current)
      setCopiedText(text)
      timer.current = setTimeout(() => setCopiedText(null), 1800)
    } catch (error) {
      if (!mounted.current) return
      clearTimeout(timer.current)
      setCopiedText(null)
      onError(error instanceof Error ? error.message : String(error))
    }
  }

  const icon = copied ? <FiCheck /> : <FiClipboard />
  const feedback = copied ? 'Copied!' : label

  return iconOnly
    ? <Tooltip content={feedback}><IconButton label={feedback} size="sm" variant={variant} className={copied ? common.success : undefined} onClick={() => void copy()}>{icon}</IconButton></Tooltip>
    : <Button size="sm" variant={variant} leadingIcon={icon} className={copied ? common.success : undefined} onClick={() => void copy()}>{feedback}</Button>
}
