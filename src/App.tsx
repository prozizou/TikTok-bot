import { useState } from 'react'
import IdeaGenerator from './components/IdeaGenerator'
import Planner from './components/Planner'
import Analytics from './components/Analytics'
import CommentReplies from './components/CommentReplies'
import EngagementSession from './components/EngagementSession'

const TABS = [
  { id: 'idees', label: '💡 Idées', el: <IdeaGenerator /> },
  { id: 'planning', label: '📅 Planning', el: <Planner /> },
  { id: 'stats', label: '📈 Stats', el: <Analytics /> },
  { id: 'reponses', label: '💬 Réponses', el: <CommentReplies /> },
  { id: 'session', label: '🤝 Session', el: <EngagementSession /> },
] as const

export default function App() {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>(() =>
    location.search.includes('tiktok=') || location.hash === '#stats' ? 'stats' : 'idees',
  )
  return (
    <div className="app">
      <header>
        <h1>Croissance TikTok</h1>
        <p className="muted">Ton assistant pour créer mieux, publier au bon moment et engager ta communauté.</p>
        <nav>
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'tab active' : 'tab'} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <main>{TABS.find((t) => t.id === tab)!.el}</main>
      <footer className="muted">Tes données restent dans ce navigateur (localStorage).</footer>
    </div>
  )
}
