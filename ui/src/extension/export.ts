import { getRecord } from '../storage/database'

const urls = new Map<string, string>()
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.tab || (sender.url && !sender.url.startsWith(chrome.runtime.getURL('')))) return
  if (message?.kind === 'AUTO_UI_EXPORT_URL') {
    void getRecord<{ id: string; blob: Blob }>('exports', message.id).then(record => {
      if (!record) throw new Error('Export file is unavailable')
      const previous = urls.get(record.id)
      if (previous) URL.revokeObjectURL(previous)
      const url = URL.createObjectURL(record.blob)
      urls.set(record.id, url)
      respond({ url })
    }).catch(error => respond({ error: String(error) }))
    return true
  }
  if (message?.kind === 'AUTO_UI_EXPORT_REVOKE') {
    const url = urls.get(message.id)
    if (url) URL.revokeObjectURL(url)
    urls.delete(message.id)
    respond({ ok: true })
  }
})
