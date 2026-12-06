import type { ReactNode } from 'react'
import { FiActivity, FiCalendar, FiDatabase, FiGitBranch, FiMoon, FiSun, FiTarget } from 'react-icons/fi'
import { IconButton } from './ui/components/button/Button'
import { Badge } from './ui/components/badge/Badge'
import { Tooltip } from './ui/components/tooltip/Tooltip'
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
      <div className={s.site}>
        <span className={s.siteDot} data-live={site !== 'Browser preview' && site !== 'No accessible website'} />
        <Tooltip className={s.siteTooltip} content={site} onlyWhenTruncated><span className={s.siteName}>{site}</span></Tooltip>
      </div>
      {picking ? <Badge tone="warning">Picking</Badge> : running ? <Badge tone="success">Running</Badge> : null}
      <Tooltip content={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}><IconButton label="Toggle color theme" variant="ghost" size="sm" onClick={onTheme}>
        {theme === 'dark' ? <FiSun /> : <FiMoon />}
      </IconButton></Tooltip>
    </header>
    <nav className={s.navigation} aria-label="Main navigation">
      {items.map(item => <button key={item.id} type="button" aria-current={view === item.id ? 'page' : undefined}
        className={s.navButton} onClick={() => onView(item.id)}>
        <item.icon size={17} /><span>{item.label}</span>
      </button>)}
    </nav>
    <main className={s.main}>{children}</main>
    <footer className={s.footer}><span>Flowloom · v0.4</span></footer>
  </div>
}
