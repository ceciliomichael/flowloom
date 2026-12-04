export type Frequency = 'once' | 'interval' | 'daily' | 'weekdays' | 'weekly' | 'monthly'
export const frequencyOptions: { value: Frequency; label: string }[] = [
  { value: 'once', label: 'One time' }, { value: 'interval', label: 'Every N minutes' },
  { value: 'daily', label: 'Daily' }, { value: 'weekdays', label: 'Every weekday' },
  { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' },
]
export interface Schedule {
  id: string
  workflowId: string
  enabled: boolean
  frequency: Frequency
  startAt: number
  intervalMinutes: number
  startUrl: string
  closeTab: boolean
  nextAt: number | null
  lastAt?: number
  lastError?: string
}

const key = 'auto-ui-schedules-v1'
export async function listSchedules(): Promise<Schedule[]> {
  const result = await chrome.storage.local.get(key)
  return Array.isArray(result[key]) ? result[key] : []
}
export async function saveSchedules(schedules: Schedule[]) {
  await chrome.storage.local.set({ [key]: schedules })
}

export function nextOccurrence(schedule: Pick<Schedule, 'startAt' | 'frequency' | 'intervalMinutes'>, after: number): number | null {
  const { startAt, frequency, intervalMinutes } = schedule
  if (!Number.isFinite(startAt) || !Number.isFinite(after)) throw new Error('Invalid schedule time')
  if (frequency === 'once') return startAt > after ? startAt : null
  if (frequency === 'interval') {
    if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 43200) throw new Error('Interval must be 1–43,200 minutes')
    const interval = intervalMinutes * 60000
    return startAt > after ? startAt : startAt + (Math.floor((after - startAt) / interval) + 1) * interval
  }
  const anchor = new Date(startAt)
  const current = new Date(Math.max(startAt, after))
  const sameClock = (year: number, month: number, day: number) =>
    new Date(year, month, day, anchor.getHours(), anchor.getMinutes(), anchor.getSeconds(), anchor.getMilliseconds())
  if (frequency === 'monthly') {
    let monthOffset = Math.max(0, (current.getFullYear() - anchor.getFullYear()) * 12 + current.getMonth() - anchor.getMonth())
    for (let attempt = 0; attempt < 3; attempt++, monthOffset++) {
      const first = new Date(anchor.getFullYear(), anchor.getMonth() + monthOffset, 1)
      const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
      const next = sameClock(first.getFullYear(), first.getMonth(), Math.min(anchor.getDate(), last)).getTime()
      if (next >= startAt && next > after) return next
    }
  }
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  const dayOffset = Math.max(0, day(current) - day(anchor))
  const period = frequency === 'weekly' ? 7 : 1
  let offset = Math.floor(dayOffset / period) * period
  for (let attempt = 0; attempt < 8; attempt++, offset += period) {
    const candidate = sameClock(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + offset)
    if (frequency === 'weekdays' && [0, 6].includes(candidate.getDay())) continue
    if (candidate.getTime() >= startAt && candidate.getTime() > after) return candidate.getTime()
  }
  throw new Error('Could not calculate the next scheduled time')
}

export function validateSchedule(input: Schedule, now = Date.now()): Schedule {
  if (!input || typeof input.id !== 'string' || !input.id || typeof input.workflowId !== 'string' || !input.workflowId) throw new Error('Choose a workflow')
  if (!['once', 'interval', 'daily', 'weekdays', 'weekly', 'monthly'].includes(input.frequency)) throw new Error('Invalid schedule frequency')
  if (!Number.isFinite(input.startAt) || !Number.isFinite(new Date(input.startAt).getTime())) throw new Error('Enter a valid start date and time')
  if (typeof input.enabled !== 'boolean' || typeof input.closeTab !== 'boolean' || typeof input.startUrl !== 'string') throw new Error('Invalid schedule settings')
  const nextAt = input.enabled ? nextOccurrence(input, now) : null
  if (input.enabled && nextAt === null) throw new Error('Choose a future time for a one-time schedule')
  return { id: input.id, workflowId: input.workflowId, enabled: input.enabled, frequency: input.frequency, startAt: input.startAt,
    intervalMinutes: input.intervalMinutes, startUrl: input.startUrl.trim(), closeTab: input.closeTab, nextAt }
}
