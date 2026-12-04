import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextOccurrence, validateSchedule, type Schedule } from '../src/storage/schedules'

const time = (year: number, month: number, day: number, hour = 8, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).getTime()
const anchor = time(2026, 12, 4)
const schedule: Schedule = { id: 's', workflowId: 'w', enabled: true, frequency: 'once', startAt: anchor,
  intervalMinutes: 60, startUrl: 'https://example.com/', closeTab: true, nextAt: null }

test('one-time and interval scheduling use strict future occurrences', () => {
  assert.equal(nextOccurrence(schedule, anchor - 1), anchor)
  assert.equal(nextOccurrence(schedule, anchor), null)
  const interval = { ...schedule, frequency: 'interval' as const }
  assert.equal(nextOccurrence(interval, anchor + 3 * 3600000 + 10), anchor + 4 * 3600000)
  assert.throws(() => nextOccurrence({ ...interval, intervalMinutes: 0 }, anchor), /Interval/)
  assert.throws(() => validateSchedule(schedule, anchor), /future/)
  assert.equal(validateSchedule({ ...schedule, enabled: false }, anchor).nextAt, null)
})

test('calendar recurrence preserves local time and clamps monthly dates', () => {
  assert.equal(nextOccurrence({ ...schedule, frequency: 'daily' }, time(2026, 12, 4, 9)), time(2026, 12, 5))
  assert.equal(nextOccurrence({ ...schedule, frequency: 'weekdays' }, anchor), time(2026, 12, 7))
  assert.equal(nextOccurrence({ ...schedule, frequency: 'weekly' }, time(2026, 12, 5)), time(2026, 12, 11))
  const monthly = { ...schedule, frequency: 'monthly' as const, startAt: time(2027, 1, 31) }
  assert.equal(nextOccurrence(monthly, time(2027, 1, 31)), time(2027, 2, 28))
  assert.equal(nextOccurrence(monthly, time(2027, 2, 28)), time(2027, 3, 31))
  assert.equal(nextOccurrence({ ...monthly, startAt: time(2028, 1, 31) }, time(2028, 2, 1)), time(2028, 2, 29))
})
