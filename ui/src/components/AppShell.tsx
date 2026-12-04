import type { ReactNode } from 'react'
import { FiActivity, FiBox, FiCalendar, FiDatabase, FiGitBranch, FiMoon, FiSun, FiTarget } from 'react-icons/fi'
import { IconButton } from './ui/components/button/Button'
import { Badge } from './ui/components/badge/Badge'
import s from './AppShell.module.css'

export type View = 'workflows' | 'elements' | 'data' | 'schedules' | 'execution'
const items = [
  { id: 'workflows', label: 'Workflows', icon: FiGitBranch },
  { id: 'elements', label: 'Elements', icon: FiTarget },
  { id: 'data', label: 'Data', icon: FiDatabase },
  { id: 'schedules', label: 'Schedules', icon: FiCalendar },
  { id: 'execution', label: 'Run log', icon: FiActivity },
] as const

export function AppShell({ view, onView, site, picking, running, theme, onTheme, children }: {
  view: View; onView: (view: View) => void; site: string; picking: boolean; running: boolean
  theme: 'light' | 'dark'; onTheme: () => void; children: ReactNode
}) {
  return <div className={s.shell}>
    <header className={s.header}>
      <div className={s.brand}>
        <span className={s.brandMark}><FiBox /></span>
        <div><h1>Auto UI</h1><span>Browser automation studio</span></div>
      </div>
      <IconButton label="Toggle color theme" variant="ghost" size="sm" onClick={onTheme}>
        {theme === 'dark' ? <FiSun /> : <FiMoon />}
      </IconButton>
    </header>
    <div className={s.site}>
      <span className={s.siteDot} data-live={site !== 'Browser preview' && site !== 'No accessible website'} />
      <span className={s.siteName} title={site}>{site}</span>
      {picking ? <Badge tone="warning">Picking</Badge> : running ? <Badge tone="success">Running</Badge> : <Badge>Local</Badge>}
    </div>
    <nav className={s.navigation} aria-label="Main navigation">
      {items.map(item => <button key={item.id} type="button" aria-current={view === item.id ? 'page' : undefined}
        className={s.navButton} onClick={() => onView(item.id)}>
        <item.icon size={17} /><span>{item.label}</span>
      </button>)}
    </nav>
    <main className={s.main}>{children}</main>
    <footer className={s.footer}><span>Auto UI · v0.2</span><span>Local workspace</span></footer>
  </div>
}
