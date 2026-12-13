import { useState } from 'react'
import { Card, PageHeader } from '../components/ui'
import { log, useLog, type Level } from '../lib/log'
import { fmtTime } from '../lib/storage'

const LEVELS: Record<Level, string> = { info: 'Info', succes: 'Succès', alerte: 'Alerte', erreur: 'Erreur' }

export default function Activity() {
  const entries = useLog()
  const [level, setLevel] = useState<Level | 'tous'>('tous')
  const [q, setQ] = useState('')
  const list = entries.filter((e) => (level === 'tous' || e.level === level) && (!q || `${e.source} ${e.message}`.toLowerCase().includes(q.toLowerCase())))

  return (
    <>
      <PageHeader
        title="Journal"
        intro="Tout ce que fait l’app, en temps réel : synchronisations, rappels, actions notées pendant tes sessions, erreurs. Les 500 derniers événements sont gardés dans ce navigateur."
        actions={<button className="secondary" onClick={() => log.clear()}>Vider le journal</button>}
      />
      <div className="filters">
        <input placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
        {(['tous', 'info', 'succes', 'alerte', 'erreur'] as const).map((l) => (
          <button key={l} className={level === l ? 'chip active' : 'chip'} onClick={() => setLevel(l)}>
            {l === 'tous' ? 'Tout' : LEVELS[l]} ({l === 'tous' ? entries.length : entries.filter((e) => e.level === l).length})
          </button>
        ))}
      </div>
      <Card>
        <ul className="log">
          {list.map((e) => (
            <li key={e.id} className={e.level}>
              <time>{fmtTime(e.ts)}</time>
              <span className={`badge ${e.level}`}>{LEVELS[e.level]}</span>
              <span className="source">{e.source}</span>
              <span className="grow">{e.message}</span>
            </li>
          ))}
        </ul>
        {!list.length && <p className="empty">Rien pour l’instant.</p>}
      </Card>
    </>
  )
}
