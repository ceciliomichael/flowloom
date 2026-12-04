import { useEffect, useState } from 'react'
import { isExtension } from '../../extension/browser'
import { runtimeRequest } from '../../extension/messages'
import type { Schedule } from '../../storage/schedules'
import { listRuns, type RunRecord } from '../../storage/runs'

export function useSchedules(onError: (message: string) => void) {
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [runs, setRuns] = useState<RunRecord[]>([])
  useEffect(() => {
    if (!isExtension()) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function refresh() {
      try {
        const [next, history] = await Promise.all([runtimeRequest<Schedule[]>({ kind: 'AUTO_UI_RUNTIME_SCHEDULES' }), listRuns()])
        if (active) { setSchedules(next); setRuns(history) }
      } catch (error) { if (active) onError(String(error)) }
      finally { if (active) timer = setTimeout(() => void refresh(), 2000) }
    }
    void refresh()
    return () => { active = false; clearTimeout(timer) }
  }, [onError])

  async function save(schedule: Schedule) {
    const saved = await runtimeRequest<Schedule>({ kind: 'AUTO_UI_RUNTIME_SCHEDULE_SAVE', schedule })
    setSchedules(previous => [...previous.filter(item => item.id !== saved.id), saved])
  }
  async function remove(id: string) {
    await runtimeRequest({ kind: 'AUTO_UI_RUNTIME_SCHEDULE_DELETE', id })
    setSchedules(previous => previous.filter(item => item.id !== id))
  }
  return { schedules, runs, save, remove }
}
