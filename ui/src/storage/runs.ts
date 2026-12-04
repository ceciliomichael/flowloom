import type { RunLog, Variables } from '../engine/types'
import { getAll, putRecord, removeRecord } from './database'

export type RunStatus = 'idle' | 'running' | 'paused' | 'completed' | 'stopped' | 'failed' | 'interrupted' | 'skipped'
export interface RunRecord {
  id: string
  workflowId: string
  runName: string
  status: Exclude<RunStatus, 'idle'>
  startedAt: number
  endedAt?: number
  scheduleId?: string
  tabId?: number
  ownsTab?: boolean
  activePath: string
  logs: RunLog[]
  variables: Variables
}
export interface RunState {
  status: RunStatus
  runName: string
  activePath: string
  logs: RunLog[]
  variables: Variables
  id?: string
  confirmation?: { id: string; message: string }
}
export const emptyRun: RunState = { status: 'idle', runName: '', activePath: '', logs: [], variables: {} }

export async function listRuns() {
  return (await getAll<RunRecord>('runs')).sort((a, b) => b.startedAt - a.startedAt)
}
export const saveRun = (run: RunRecord) => putRecord('runs', run)

export async function trimRuns() {
  const runs = await listRuns()
  for (const run of runs.slice(50)) {
    if (run.status !== 'running' && run.status !== 'paused') await removeRecord('runs', run.id)
  }
}
