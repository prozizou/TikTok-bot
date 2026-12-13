import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Pause, Play, Plus, Star, Trash2 } from 'lucide-react'
import { Card, Kpi, PageHeader, Tabs } from '../components/ui'
import { useActions, useLimits, useTargets, type ActionLog, type Target } from '../lib/data'
import { dateKey, fmt, uid, useStore } from '../lib/storage'
import { log } from '../lib/log'

const STATUS: Record<Target['status'], string> = { 'a-voir': 'À voir', interagi: 'Interagi', suivi: 'Suivi', ignore: 'Ignoré' }

const COMMENT_PROMPTS = [
  'Réagis à un détail précis de la vidéo (pas juste « trop bien »).',
  'Pose une vraie question sur leur méthode ou leur matériel.',
  'Partage ta propre expérience en une phrase.',
  'Complète leur conseil avec une astuce de ta niche.',
  'Félicite un progrès concret que tu remarques.',
]

const profileUrl = (h: string) =>
  /^https?:\/\//i.test(h) ? h : `https://www.tiktok.com/@${encodeURIComponent(h.replace(/^@/, '').trim())}`

export default function Audience() {
  const [view, setView] = useState<'cibles' | 'session'>('cibles')
  return (
    <>
      <PageHeader
        title="Audience"
        intro="Repère les comptes de ta niche, classe-les, puis échange avec eux pendant une session guidée. Chaque j’aime, commentaire ou abonnement est fait par toi sur TikTok : l’app t’organise et fait respecter tes limites."
      />
      <Tabs value={view} onChange={setView} tabs={[['cibles', 'Comptes surveillés'], ['session', 'Session d’engagement']]} />
      {view === 'cibles' ? <Watchlist /> : <Session />}
    </>
  )
}

interface Filters {
  q: string
  niche: string
  status: Target['status'] | 'tous'
  minScore: number
  minFollowers: number
  maxFollowers: number
}

const DEFAULT_FILTERS: Filters = { q: '', niche: '', status: 'tous', minScore: 1, minFollowers: 0, maxFollowers: 0 }

function useFiltered() {
  const [targets] = useTargets()
  const [f, setF] = useStore<Filters>('audience-filters', DEFAULT_FILTERS)
  const list = useMemo(
    () =>
      targets
        .filter(
          (t) =>
            (!f.q || `${t.handle} ${t.notes}`.toLowerCase().includes(f.q.toLowerCase())) &&
            (!f.niche || t.niche === f.niche) &&
            (f.status === 'tous' || t.status === f.status) &&
            t.score >= f.minScore &&
            t.followers >= f.minFollowers &&
            (!f.maxFollowers || t.followers <= f.maxFollowers),
        )
        .sort((a, b) => b.score - a.score || a.addedAt - b.addedAt),
    [targets, f],
  )
  return { list, f, setF }
}

function Watchlist() {
  const [targets, setTargets] = useTargets()
  const { list, f, setF } = useFiltered()
  const [draft, setDraft] = useState({ handle: '', niche: '', followers: 0, score: 3, notes: '' })
  const niches = [...new Set(targets.map((t) => t.niche).filter(Boolean))].sort()

  const add = () => {
    const handles = draft.handle.split(/[\s,]+/).filter(Boolean)
    if (!handles.length) return
    const fresh = handles
      .filter((h) => !targets.some((t) => t.handle.toLowerCase() === h.toLowerCase()))
      .map((h): Target => ({ id: uid(), handle: h.startsWith('@') || h.startsWith('http') ? h : `@${h}`, niche: draft.niche, followers: draft.followers, score: draft.score, status: 'a-voir', notes: draft.notes, addedAt: Date.now() }))
    setTargets([...targets, ...fresh])
    log.info('Audience', `${fresh.length} compte(s) ajouté(s) à la liste`)
    setDraft({ ...draft, handle: '', notes: '' })
  }

  const patch = (id: string, p: Partial<Target>) => setTargets((prev) => prev.map((t) => (t.id === id ? { ...t, ...p } : t)))

  return (
    <>
      <Card title="Ajouter des comptes">
        <div className="form-grid four">
          <label className="span-2">
            Comptes (@nom, plusieurs possibles)
            <input value={draft.handle} onChange={(e) => setDraft({ ...draft, handle: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="@chef_rapide, @recettes_etudiant" />
          </label>
          <label>
            Niche
            <input list="niches" value={draft.niche} onChange={(e) => setDraft({ ...draft, niche: e.target.value })} placeholder="cuisine" />
            <datalist id="niches">{niches.map((n) => <option key={n} value={n} />)}</datalist>
          </label>
          <label>
            Abonnés (environ)
            <input type="number" min={0} value={draft.followers} onChange={(e) => setDraft({ ...draft, followers: Number(e.target.value) })} />
          </label>
          <label className="span-2">
            Note
            <input value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="ex. commentaires très actifs" />
          </label>
          <label>
            Pertinence
            <Stars value={draft.score} onChange={(score) => setDraft({ ...draft, score })} />
          </label>
          <button onClick={add} disabled={!draft.handle.trim()}><Plus size={16} /> Ajouter</button>
        </div>
        <p className="muted small">
          Où les trouver : cherche un hashtag de ta niche dans TikTok, regarde qui commente les gros comptes de ta niche, et note les comptes de taille proche de la tienne.
        </p>
      </Card>

      <Card title={`Liste (${list.length}/${targets.length})`}>
        <div className="filters">
          <input placeholder="Rechercher…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
          <select value={f.niche} onChange={(e) => setF({ ...f, niche: e.target.value })}>
            <option value="">Toutes niches</option>
            {niches.map((n) => <option key={n}>{n}</option>)}
          </select>
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Filters['status'] })}>
            <option value="tous">Tous statuts</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={f.minScore} onChange={(e) => setF({ ...f, minScore: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 1 ? 'Toute pertinence' : `${n}★ et plus`}</option>)}
          </select>
          <input type="number" min={0} placeholder="Abonnés min" value={f.minFollowers || ''} onChange={(e) => setF({ ...f, minFollowers: Number(e.target.value) })} />
          <input type="number" min={0} placeholder="Abonnés max" value={f.maxFollowers || ''} onChange={(e) => setF({ ...f, maxFollowers: Number(e.target.value) })} />
          <button className="link" onClick={() => setF(DEFAULT_FILTERS)}>Réinitialiser</button>
        </div>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr><th>Compte</th><th>Niche</th><th>Abonnés</th><th>Pertinence</th><th>Statut</th><th>Note</th><th></th></tr>
            </thead>
            <tbody>
              {list.map((t) => (
                <tr key={t.id}>
                  <td><a href={profileUrl(t.handle)} target="_blank" rel="noreferrer">{t.handle} <ExternalLink size={12} /></a></td>
                  <td>{t.niche}</td>
                  <td>{t.followers ? fmt(t.followers) : ''}</td>
                  <td><Stars value={t.score} onChange={(score) => patch(t.id, { score })} /></td>
                  <td>
                    <select value={t.status} onChange={(e) => patch(t.id, { status: e.target.value as Target['status'] })}>
                      {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td className="muted">{t.notes}</td>
                  <td><button className="icon" aria-label="Retirer" onClick={() => setTargets((prev) => prev.filter((x) => x.id !== t.id))}><Trash2 size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!list.length && <p className="empty">Aucun compte ne correspond.</p>}
      </Card>
    </>
  )
}

function Stars({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <span className="stars" role="radiogroup" aria-label="Pertinence">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} sur 5`} onClick={() => onChange(n)} className={n <= value ? 'on' : ''}>
          <Star size={15} />
        </button>
      ))}
    </span>
  )
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function Session() {
  const [targets, setTargets] = useTargets()
  const [actions, setActions] = useActions()
  const [limits] = useLimits()
  const [goalMin, setGoalMin] = useStore('session-goal', 20)
  const [time, setTime] = useStore<{ date: string; seconds: number }>('session-time', { date: dateKey(), seconds: 0 })
  const [running, setRunning] = useState(false)
  const [warning, setWarning] = useState('')
  const [prompt, setPrompt] = useState(0)

  const today = dateKey()
  const seconds = time.date === today ? time.seconds : 0
  const active = running && seconds < goalMin * 60
  const todays = actions.filter((a) => dateKey(new Date(a.ts)) === today)
  const count = (k: ActionLog['kind']) => todays.filter((a) => a.kind === k).length
  const queue = targets.filter((t) => t.status === 'a-voir' || t.status === 'interagi').sort((a, b) => b.score - a.score)

  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setTime((p) => ({ date: dateKey(), seconds: (p.date === dateKey() ? p.seconds : 0) + 1 })), 1000)
    return () => clearInterval(t)
  }, [active, setTime])

  const record = (target: Target, kind: ActionLog['kind']) => {
    const max = { like: limits.likes, comment: limits.comments, follow: limits.follows }[kind]
    if (count(kind) >= max) {
      setWarning(`Limite du jour atteinte pour cette action (${max}). Reprends demain : c’est ce qui protège ton compte.`)
      log.alerte('Audience', `Limite quotidienne atteinte (${kind})`)
      return
    }
    const last = todays[0]?.ts ?? 0
    if (Date.now() - last < limits.minSeconds * 1000) {
      setWarning(`Doucement : attends au moins ${limits.minSeconds} secondes entre deux actions, et prends le temps de regarder la vidéo.`)
      return
    }
    setWarning('')
    setActions((prev) => [{ ts: Date.now(), kind, targetId: target.id }, ...prev].slice(0, 2000))
    setTargets((prev) =>
      prev.map((t) => (t.id === target.id ? { ...t, lastAction: Date.now(), status: kind === 'follow' ? 'suivi' : t.status === 'a-voir' ? 'interagi' : t.status } : t)),
    )
    log.info('Audience', `${{ like: 'J’aime', comment: 'Commentaire', follow: 'Abonnement' }[kind]} noté pour ${target.handle}`)
  }

  const done = (t: Target, k: ActionLog['kind']) => todays.some((a) => a.targetId === t.id && a.kind === k)

  return (
    <>
      <div className="kpis">
        <Kpi label="Temps aujourd’hui" value={mmss(seconds)} hint={`objectif ${goalMin} min`} />
        <Kpi label="J’aime" value={`${count('like')} / ${limits.likes}`} />
        <Kpi label="Commentaires" value={`${count('comment')} / ${limits.comments}`} />
        <Kpi label="Abonnements" value={`${count('follow')} / ${limits.follows}`} />
      </div>
      <Card>
        <div className="progress"><div style={{ width: `${Math.min(100, (seconds / (goalMin * 60)) * 100)}%` }} /></div>
        <div className="row wrap">
          <button onClick={() => setRunning(!active)} disabled={!active && seconds >= goalMin * 60}>
            {active ? <><Pause size={16} /> Pause</> : <><Play size={16} /> {seconds ? 'Reprendre' : 'Démarrer la session'}</>}
          </button>
          <label className="inline">
            Objectif (min)
            <input type="number" min={5} max={120} value={goalMin} onChange={(e) => setGoalMin(Math.max(1, Number(e.target.value)))} />
          </label>
          {seconds >= goalMin * 60 && <span className="up">Objectif atteint, bravo !</span>}
          <span className="muted small">Limites et rythme réglables dans Réglages.</span>
        </div>
        <p className="tip">
          <strong>Idée de commentaire :</strong> {COMMENT_PROMPTS[prompt]}{' '}
          <button className="link" onClick={() => setPrompt((prompt + 1) % COMMENT_PROMPTS.length)}>Autre idée</button>
        </p>
        {warning && <p className="notice warn">{warning}</p>}
      </Card>
      <Card title={`À voir (${queue.length})`}>
        <ul className="list">
          {queue.map((t) => (
            <li key={t.id}>
              <div className="grow">
                <a href={profileUrl(t.handle)} target="_blank" rel="noreferrer">{t.handle} <ExternalLink size={12} /></a>
                <div className="muted small">{[t.niche, t.followers ? `${fmt(t.followers)} abonnés` : '', '★'.repeat(t.score), t.notes].filter(Boolean).join(' · ')}</div>
              </div>
              <div className="row">
                {(['like', 'comment', 'follow'] as const).map((k) => (
                  <button key={k} className={done(t, k) ? 'chip active' : 'chip'} onClick={() => record(t, k)} disabled={done(t, k)}>
                    {{ like: 'J’aime', comment: 'Commenté', follow: 'Suivi' }[k]}{done(t, k) ? ' ✓' : ''}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {!queue.length && <p className="empty">Ajoute des comptes dans « Comptes surveillés » pour remplir ta session.</p>}
      </Card>
    </>
  )
}
