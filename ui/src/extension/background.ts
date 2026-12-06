import { readWorkspace } from '../storage/workflows'
import { listSchedules } from '../storage/schedules'
import { clearStaleExports } from './downloads'
import { controlRun, getRunState, recoverInterruptedRuns, startRun } from './runner'
import { deleteSchedule, handleAlarm, putSchedule, reconcileSchedules } from './scheduler'
import type { RuntimeRequest } from './messages'

function configurePanel() {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
    .catch(error => console.error('Flowloom side panel:', error))
}
function report(error: unknown) { console.error('Flowloom background:', error) }

const ready = recoverInterruptedRuns().then(clearStaleExports).then(reconcileSchedules)
ready.catch(report)
chrome.runtime.onInstalled.addListener(() => { configurePanel(); void ready.then(reconcileSchedules).catch(report) })
chrome.runtime.onStartup.addListener(() => { configurePanel(); void ready.then(reconcileSchedules).catch(report) })
configurePanel()

chrome.alarms.onAlarm.addListener(alarm => {
  void ready.then(() => handleAlarm(alarm.name)).catch(report)
})

chrome.runtime.onMessage.addListener((message: RuntimeRequest, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('index.html')) return
  if (!message?.kind || !message.kind.startsWith('AUTO_UI_RUNTIME_')) return
  void ready.then(async () => {
    switch (message.kind) {
      case 'AUTO_UI_RUNTIME_STATE': return await getRunState()
      case 'AUTO_UI_RUNTIME_START': {
        const validated = readWorkspace({ workflows: [message.workflow], elements: message.elements, activeId: message.workflow.id })
        return await startRun({ workflow: validated.workflows[0], elements: validated.elements, tabId: message.tabId })
      }
      case 'AUTO_UI_RUNTIME_CONTROL':
        await controlRun(message.id, message.action, message.confirmationId, message.accepted)
        return null
      case 'AUTO_UI_RUNTIME_SCHEDULES': return await listSchedules()
      case 'AUTO_UI_RUNTIME_SCHEDULE_SAVE': return await putSchedule(message.schedule)
      case 'AUTO_UI_RUNTIME_SCHEDULE_DELETE': await deleteSchedule(message.id); return null
      default: throw new Error('Unknown runtime request')
    }
  }).then(value => respond({ ok: true, value })).catch(error => respond({ ok: false, error: error instanceof Error ? error.message : String(error) }))
  return true
})
