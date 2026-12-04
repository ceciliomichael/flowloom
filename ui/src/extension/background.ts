function configurePanel() {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
    .catch(error => console.error('Auto UI side panel:', error))
}

chrome.runtime.onInstalled.addListener(configurePanel)
chrome.runtime.onStartup.addListener(configurePanel)
configurePanel()
