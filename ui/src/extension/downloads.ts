import { getAll, putRecord, removeRecord } from '../storage/database'
import { outputFilename } from '../features/datasets/files'

let creating: Promise<void> | undefined
async function ensureExportDocument() {
  const url = chrome.runtime.getURL('export.html')
  const contexts = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT], documentUrls: [url] })
  if (contexts.length) return
  if (!creating) {
    creating = chrome.offscreen.createDocument({
      url: 'export.html', reasons: [chrome.offscreen.Reason.BLOBS],
      justification: 'Create local Blob URLs for downloading workflow-generated spreadsheets.',
    }).finally(() => { creating = undefined })
  }
  await creating
}

export async function clearStaleExports() {
  for (const record of await getAll<{ id: string }>('exports')) await removeRecord('exports', record.id)
}

export async function downloadBlob(blob: Blob, filename: string, format: 'xlsx' | 'csv', signal: AbortSignal) {
  signal.throwIfAborted()
  const id = crypto.randomUUID()
  let downloadId: number | undefined
  try {
    await putRecord('exports', { id, blob })
    await ensureExportDocument()
    const response = await chrome.runtime.sendMessage({ kind: 'AUTO_UI_EXPORT_URL', id }) as { url?: string; error?: string } | undefined
    if (!response?.url?.startsWith('blob:' + chrome.runtime.getURL(''))) throw new Error(response?.error || 'Unable to create a download URL')
    signal.throwIfAborted()
    downloadId = await chrome.downloads.download({ url: response.url, filename: outputFilename(filename, format), saveAs: false, conflictAction: 'uniquify' })
    const deadline = Date.now() + 120000
    while (Date.now() < deadline) {
      signal.throwIfAborted()
      const [item] = await chrome.downloads.search({ id: downloadId })
      if (item?.state === 'complete') return
      if (!item || item.state === 'interrupted') throw new Error('Download interrupted: ' + (item?.error || 'Unknown error'))
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    throw new Error('Download timed out')
  } catch (error) {
    if (downloadId !== undefined) await chrome.downloads.cancel(downloadId).catch(() => {})
    throw error
  } finally {
    await chrome.runtime.sendMessage({ kind: 'AUTO_UI_EXPORT_REVOKE', id }).catch(() => {})
    await removeRecord('exports', id).catch(() => {})
    await chrome.offscreen.closeDocument().catch(() => {})
  }
}
