import { useState } from 'react'
import { todayLocal, useLocalState } from '../lib/storage'
import TikTokConnect, { type TikTokStats } from './TikTokConnect'

interface Entry {
  date: string
  followers: number
  views: number
  likes: number
  comments: number
  shares: number
}

const fmt = (n: number) => n.toLocaleString('fr-FR')

function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null
  const w = 320
  const h = 80
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 6 - ((v - min) / range) * (h - 12)}`)
  return (
    <figure className="spark">
      <figcaption>{label}</figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
        <polyline points={pts.join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
    </figure>
  )
}

export default function Analytics() {
  const [entries, setEntries] = useLocalState<Entry[]>('stats', [])
  const [form, setForm] = useState<Entry>(() => ({
    date: todayLocal(),
    followers: 0,
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
  }))

  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
  const last = sorted.at(-1)
  const prev = sorted.at(-2)
  const engagement = (e?: Entry) => (e && e.views ? ((e.likes + e.comments + e.shares) / e.views) * 100 : 0)

  // Import TikTok : enregistre (ou remplace) la ligne du jour.
  const importTikTok = ({ user, videos }: TikTokStats) => {
    const sum = (k: 'view_count' | 'comment_count' | 'share_count') => videos.reduce((a, v) => a + (v[k] ?? 0), 0)
    const entry: Entry = {
      date: todayLocal(),
      followers: user.follower_count,
      views: sum('view_count'),
      likes: videos.reduce((a, v) => a + (v.like_count ?? 0), 0),
      comments: sum('comment_count'),
      shares: sum('share_count'),
    }
    setEntries((prev) => [...prev.filter((e) => e.date !== entry.date), entry])
  }

  const save = () => setEntries([...entries.filter((e) => e.date !== form.date), form])

  const num = (k: keyof Entry) => (
    <label key={k}>
      {{ followers: 'Abonnés (total)', views: 'Vues', likes: "J'aime", comments: 'Commentaires', shares: 'Partages', date: '' }[k]}
      <input type="number" min={0} value={form[k] as number} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} />
    </label>
  )

  const delta = (a?: number, b?: number) => {
    if (a === undefined || b === undefined) return null
    const d = a - b
    return <span className={d >= 0 ? 'up' : 'down'}>{d >= 0 ? '+' : ''}{fmt(d)}</span>
  }

  return (
    <section>
      <h2>Statistiques</h2>
      <p className="muted">
        Connecte ton compte pour importer tes chiffres automatiquement (une ligne par jour), ou saisis-les à la main
        depuis TikTok Studio. Vues, j'aime, commentaires et partages sont les totaux de tes vidéos récentes.
        Un taux d'engagement au-dessus de 5 % est généralement considéré comme bon.
      </p>
      <TikTokConnect onSync={importTikTok} />
      {last && (
        <div className="kpis">
          <div className="kpi"><span>Abonnés</span><strong>{fmt(last.followers)}</strong>{delta(last.followers, prev?.followers)}</div>
          <div className="kpi"><span>Vues</span><strong>{fmt(last.views)}</strong>{delta(last.views, prev?.views)}</div>
          <div className="kpi"><span>J'aime</span><strong>{fmt(last.likes)}</strong>{delta(last.likes, prev?.likes)}</div>
          <div className="kpi"><span>Commentaires</span><strong>{fmt(last.comments)}</strong>{delta(last.comments, prev?.comments)}</div>
          <div className="kpi"><span>Engagement</span><strong>{engagement(last).toFixed(1)} %</strong></div>
        </div>
      )}
      <div className="sparks">
        <Sparkline values={sorted.map((e) => e.followers)} label="Abonnés" />
        <Sparkline values={sorted.map(engagement)} label="Taux d'engagement (%)" />
      </div>
      <div className="form grid">
        <label>
          Date
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </label>
        {(['followers', 'views', 'likes', 'comments', 'shares'] as const).map(num)}
        <button onClick={save}>Enregistrer</button>
      </div>
      {sorted.length > 0 && (
        <table>
          <thead>
            <tr><th>Date</th><th>Abonnés</th><th>Vues</th><th>J'aime</th><th>Comm.</th><th>Partages</th><th>Engag.</th><th></th></tr>
          </thead>
          <tbody>
            {[...sorted].reverse().map((e) => (
              <tr key={e.date}>
                <td>{e.date.split('-').reverse().join('/')}</td>
                <td>{fmt(e.followers)}</td><td>{fmt(e.views)}</td><td>{fmt(e.likes)}</td>
                <td>{fmt(e.comments)}</td><td>{fmt(e.shares)}</td><td>{engagement(e).toFixed(1)} %</td>
                <td><button className="link" onClick={() => setEntries(entries.filter((x) => x.date !== e.date))}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
