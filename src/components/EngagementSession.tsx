import { useEffect, useState } from 'react'
import { todayLocal, uid, useLocalState } from '../lib/storage'

interface Target {
  id: string
  label: string // @compte ou lien de vidéo
  note: string
}

interface DayLog {
  date: string
  done: Record<string, { like?: boolean; comment?: boolean; follow?: boolean }>
  seconds: number
}

const COMMENT_PROMPTS = [
  'Réagis à un détail précis de la vidéo (pas juste « trop bien »).',
  'Pose une vraie question sur leur méthode ou leur matériel.',
  'Partage ta propre expérience en une phrase.',
  'Complète leur conseil avec une astuce de ta niche.',
  'Félicite un progrès concret que tu remarques.',
]

const toUrl = (s: string) => {
  const t = s.trim()
  if (/^https?:\/\//i.test(t)) return t
  const handle = t.replace(/^@/, '')
  return handle ? `https://www.tiktok.com/@${encodeURIComponent(handle)}` : ''
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function EngagementSession() {
  const [targets, setTargets] = useLocalState<Target[]>('targets', [])
  const [log, setLog] = useLocalState<DayLog>('session-log', { date: todayLocal(), done: {}, seconds: 0 })
  const [goalMin, setGoalMin] = useLocalState('session-goal', 20)
  const [label, setLabel] = useState('')
  const [note, setNote] = useState('')
  const [runningRaw, setRunning] = useState(false)
  const [prompt, setPrompt] = useState(COMMENT_PROMPTS[0])

  // Nouveau jour : on repart de zéro.
  const today = todayLocal()
  const day = log.date === today ? log : { date: today, done: {}, seconds: 0 }
  // Le minuteur s'arrête tout seul une fois l'objectif atteint.
  const running = runningRaw && day.seconds < goalMin * 60

  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      setLog((l) => {
        const cur = l.date === todayLocal() ? l : { date: todayLocal(), done: {}, seconds: 0 }
        return { ...cur, seconds: cur.seconds + 1 }
      })
    }, 1000)
    return () => clearInterval(t)
  }, [running, setLog])

  const add = () => {
    if (!label.trim()) return
    setTargets([...targets, { id: uid(), label: label.trim(), note: note.trim() }])
    setLabel('')
    setNote('')
  }

  const toggle = (id: string, k: 'like' | 'comment' | 'follow') => {
    const cur = day.done[id] ?? {}
    setLog({ ...day, done: { ...day.done, [id]: { ...cur, [k]: !cur[k] } } })
  }

  const count = (k: 'like' | 'comment' | 'follow') => Object.values(day.done).filter((d) => d[k]).length
  const pct = Math.min(100, (day.seconds / (goalMin * 60)) * 100)

  return (
    <section>
      <h2>Session d'engagement</h2>
      <p className="muted">
        Les vrais échanges avec ta niche attirent des abonnés qui restent. Liste des comptes ou vidéos de ta niche,
        lance le minuteur, puis ouvre chaque lien et interagis toi-même sur TikTok. L'app ne fait aucune action à ta
        place : elle t'aide juste à t'organiser et à suivre ce que tu as fait.
      </p>

      <div className="kpis">
        <div className="kpi"><span>Temps aujourd'hui</span><strong>{mmss(day.seconds)}</strong><span className="muted">objectif {goalMin} min</span></div>
        <div className="kpi"><span>J'aime donnés</span><strong>{count('like')}</strong></div>
        <div className="kpi"><span>Commentaires écrits</span><strong>{count('comment')}</strong></div>
        <div className="kpi"><span>Comptes suivis</span><strong>{count('follow')}</strong></div>
      </div>
      <div className="bar"><div style={{ width: `${pct}%` }} /></div>
      <div className="chips">
        <button onClick={() => setRunning(!running)} disabled={!running && day.seconds >= goalMin * 60}>{running ? 'Pause' : day.seconds ? 'Reprendre' : 'Démarrer la session'}</button>
        <label className="inline">
          Objectif (min)
          <input type="number" min={5} max={120} value={goalMin} onChange={(e) => setGoalMin(Math.max(1, Number(e.target.value)))} />
        </label>
        {pct >= 100 && <span className="up">Objectif atteint, bravo !</span>}
      </div>

      <div className="tip">
        <strong>Idée de commentaire :</strong> {prompt}{' '}
        <button className="link" onClick={() => setPrompt(COMMENT_PROMPTS[(COMMENT_PROMPTS.indexOf(prompt) + 1) % COMMENT_PROMPTS.length])}>
          Autre idée
        </button>
      </div>

      <div className="form grid">
        <label>
          Compte (@nom) ou lien de vidéo
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="@createur_de_ma_niche" onKeyDown={(e) => e.key === 'Enter' && add()} />
        </label>
        <label>
          Note (facultatif)
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex. même niche, gros commentaires" onKeyDown={(e) => e.key === 'Enter' && add()} />
        </label>
        <button onClick={add} disabled={!label.trim()}>Ajouter</button>
      </div>

      <ul className="list">
        {targets.map((t) => {
          const d = day.done[t.id] ?? {}
          const url = toUrl(t.label)
          return (
            <li key={t.id} className="target">
              <div className="grow">
                {url ? <a href={url} target="_blank" rel="noreferrer">{t.label}</a> : t.label}
                {t.note && <div className="muted small">{t.note}</div>}
              </div>
              <div className="chips">
                <button className={d.like ? 'chip active' : 'chip'} onClick={() => toggle(t.id, 'like')}>J'aime {d.like ? '✓' : ''}</button>
                <button className={d.comment ? 'chip active' : 'chip'} onClick={() => toggle(t.id, 'comment')}>Commenté {d.comment ? '✓' : ''}</button>
                <button className={d.follow ? 'chip active' : 'chip'} onClick={() => toggle(t.id, 'follow')}>Suivi {d.follow ? '✓' : ''}</button>
                <button className="link" onClick={() => setTargets(targets.filter((x) => x.id !== t.id))} aria-label="Retirer">✕</button>
              </div>
            </li>
          )
        })}
        {targets.length === 0 && <li className="muted">Ajoute 10 à 20 comptes de ta niche pour commencer.</li>}
      </ul>
    </section>
  )
}
