import { useEffect, useState, type ComponentType } from 'react'
import { Activity as ActivityIcon, BarChart3, Bot, CalendarClock, LayoutDashboard, MessageCircle, Moon, Settings as SettingsIcon, Sun, Users, UserCircle2, Menu } from 'lucide-react'
import Dashboard from './pages/Dashboard'
import Accounts from './pages/Accounts'
import Content from './pages/Content'
import Audience from './pages/Audience'
import Analytics from './pages/Analytics'
import Replies from './pages/Replies'
import Automation from './pages/Automation'
import Activity from './pages/Activity'
import Settings, { type Theme } from './pages/Settings'
import { useEngine, useEngineState } from './lib/engine'
import { useStore } from './lib/storage'

const PAGES: { id: string; label: string; icon: ComponentType<{ size?: number }>; page: ComponentType }[] = [
  { id: 'tableau', label: 'Tableau de bord', icon: LayoutDashboard, page: Dashboard },
  { id: 'comptes', label: 'Comptes', icon: UserCircle2, page: Accounts },
  { id: 'contenu', label: 'Contenu', icon: CalendarClock, page: Content },
  { id: 'audience', label: 'Audience', icon: Users, page: Audience },
  { id: 'stats', label: 'Statistiques', icon: BarChart3, page: Analytics },
  { id: 'reponses', label: 'Réponses', icon: MessageCircle, page: Replies },
  { id: 'automatisation', label: 'Automatisation', icon: Bot, page: Automation },
  { id: 'journal', label: 'Journal', icon: ActivityIcon, page: Activity },
  { id: 'reglages', label: 'Réglages', icon: SettingsIcon, page: Settings },
]

const currentPage = () => {
  const h = location.hash.slice(1)
  if (PAGES.some((p) => p.id === h)) return h
  return new URLSearchParams(location.search).has('tiktok') ? 'comptes' : 'tableau'
}

export default function App() {
  const [page, setPage] = useState(currentPage)
  const [theme, setTheme] = useStore<Theme>('theme', 'system')
  const [engine] = useEngineState()
  const [menu, setMenu] = useState(false)
  useEngine()

  useEffect(() => {
    const onHash = () => {
      setPage(currentPage())
      setMenu(false)
      document.querySelector('main')?.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    if (theme === 'system') document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const Page = PAGES.find((p) => p.id === page)!.page

  return (
    <div className="shell">
      <aside className={menu ? 'sidebar open' : 'sidebar'}>
        <div className="brand">
          <span className="logo" aria-hidden>▶</span>
          <span>Croissance TikTok</span>
        </div>
        <nav>
          {PAGES.map(({ id, label, icon: Icon }) => (
            <a key={id} href={`#${id}`} className={page === id ? 'active' : ''} aria-current={page === id ? 'page' : undefined}>
              <Icon size={18} />
              {label}
            </a>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className={`dot engine-${engine}`} /> Moteur {{ running: 'en marche', paused: 'en pause', stopped: 'arrêté' }[engine]}
        </div>
      </aside>
      <div className="content">
        <div className="topbar">
          <button className="icon menu-btn" aria-label="Menu" onClick={() => setMenu(!menu)}><Menu size={20} /></button>
          <span className="grow" />
          <button className="icon" aria-label={dark ? 'Thème clair' : 'Thème sombre'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        <main key={page}>
          <Page />
        </main>
      </div>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
    </div>
  )
}
