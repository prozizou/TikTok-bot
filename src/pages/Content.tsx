import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import IdeaGenerator from '../components/IdeaGenerator'
import { Card, PageHeader, Tabs } from '../components/ui'
import { BEST_TIMES, DAY_NAMES } from '../lib/bestTimes'
import { POST_STATUS, useAccounts, usePosts, videoIdFromUrl, type Post, type PostStatus, type Video } from '../lib/data'
import { dateKey, fmt, getStore, localDateTime, uid, useNow } from '../lib/storage'
import { log } from '../lib/log'

type View = 'file' | 'calendrier' | 'idees'

const emptyPost = (): Post => ({
  id: uid(),
  accountId: '',
  title: '',
  caption: '',
  hashtags: '',
  status: 'brouillon',
  scheduledAt: '',
  videoUrl: '',
  createdAt: Date.now(),
})

function performance(p: Post) {
  const id = videoIdFromUrl(p.videoUrl)
  if (!id || !p.accountId) return null
  return getStore<Video[]>(`videos:${p.accountId}`, []).find((v) => v.id === id) ?? null
}

export default function Content() {
  const [view, setView] = useState<View>('file')
  const [posts, setPosts] = usePosts()
  const [accounts] = useAccounts()
  const [editing, setEditing] = useState<Post | null>(null)
  const [filter, setFilter] = useState<PostStatus | 'tous'>('tous')
  const now = useNow()

  const save = (p: Post) => {
    const status: PostStatus = p.scheduledAt && (p.status === 'brouillon' || p.status === 'pret' || p.status === 'idee') ? 'programme' : p.status
    const next = { ...p, status, reminded: p.reminded && status === 'programme' ? p.reminded : false }
    setPosts((prev) => (prev.some((x) => x.id === p.id) ? prev.map((x) => (x.id === p.id ? next : x)) : [...prev, next]))
    log.info('Contenu', `« ${p.title || 'Sans titre'} » : ${POST_STATUS[status].toLowerCase()}`)
    setEditing(null)
  }

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? 'Tous comptes'

  const sorted = useMemo(
    () =>
      [...posts]
        .filter((p) => filter === 'tous' || p.status === filter)
        .sort((a, b) => (a.scheduledAt || '9999').localeCompare(b.scheduledAt || '9999') || b.createdAt - a.createdAt),
    [posts, filter],
  )

  return (
    <>
      <PageHeader
        title="Contenu"
        intro="Tes idées, brouillons et publications au même endroit. Programme une vidéo pour recevoir un rappel au bon moment, puis colle son lien une fois publiée pour suivre ses performances."
        actions={
          <button onClick={() => setEditing(emptyPost())}>
            <Plus size={16} /> Nouvelle vidéo
          </button>
        }
      />
      <Tabs value={view} onChange={setView} tabs={[['file', 'File de publication'], ['calendrier', 'Calendrier'], ['idees', 'Générateur d’idées']]} />

      {editing && <PostEditor post={editing} onSave={save} onCancel={() => setEditing(null)} />}

      {view === 'file' && (
        <Card>
          <div className="row wrap">
            {(['tous', 'idee', 'brouillon', 'pret', 'programme', 'publie'] as const).map((s) => (
              <button key={s} className={filter === s ? 'chip active' : 'chip'} onClick={() => setFilter(s)}>
                {s === 'tous' ? 'Tous' : POST_STATUS[s]} ({s === 'tous' ? posts.length : posts.filter((p) => p.status === s).length})
              </button>
            ))}
          </div>
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr><th>Vidéo</th><th>Compte</th><th>Statut</th><th>Date</th><th>Vues</th><th></th></tr>
              </thead>
              <tbody>
                {sorted.map((p) => {
                  const perf = performance(p)
                  const late = p.status === 'programme' && p.scheduledAt && new Date(p.scheduledAt).getTime() < now
                  return (
                    <tr key={p.id}>
                      <td>
                        <button className="link strong" onClick={() => setEditing(p)}>{p.title || 'Sans titre'}</button>
                      </td>
                      <td>{accountName(p.accountId)}</td>
                      <td>
                        <span className={`badge ${p.status}`}>{POST_STATUS[p.status]}</span>
                        {late && <span className="badge erreur">En retard</span>}
                      </td>
                      <td>{p.scheduledAt ? p.scheduledAt.replace('T', ' ').split(' ').map((x, i) => (i ? x : x.split('-').reverse().join('/'))).join(' à ') : ''}</td>
                      <td>{perf ? `${fmt(perf.view_count)} · ${fmt(perf.like_count)} j’aime` : ''}</td>
                      <td className="row">
                        {p.status === 'programme' && (
                          <button className="secondary small" onClick={() => setPosts((prev) => prev.map((x) => (x.id === p.id ? { ...x, status: 'publie' } : x)))}>
                            Publiée
                          </button>
                        )}
                        <button className="icon" aria-label="Supprimer" onClick={() => setPosts((prev) => prev.filter((x) => x.id !== p.id))}>
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {!sorted.length && <p className="empty">Aucune vidéo ici. Ajoute une idée depuis le générateur ou crée une vidéo.</p>}
        </Card>
      )}

      {view === 'calendrier' && <Calendar posts={posts} onOpen={setEditing} onNew={(d) => setEditing({ ...emptyPost(), scheduledAt: `${d}T${BEST_TIMES[new Date(d + 'T12:00').getDay()][2]}` })} />}

      {view === 'idees' && (
        <Card>
          <IdeaGenerator
            onAdd={(idea) => {
              setPosts((prev) => [
                ...prev,
                { ...emptyPost(), status: 'idee', title: idea.hook, caption: idea.caption, hashtags: idea.hashtags.join(' ') },
              ])
              log.info('Contenu', `Idée ajoutée : « ${idea.hook} »`)
            }}
          />
        </Card>
      )}
    </>
  )
}

function PostEditor({ post, onSave, onCancel }: { post: Post; onSave: (p: Post) => void; onCancel: () => void }) {
  const [p, setP] = useState(post)
  const [accounts] = useAccounts()
  const set = (patch: Partial<Post>) => setP({ ...p, ...patch })
  const now = useNow()
  const day = new Date(p.scheduledAt || now).getDay()

  return (
    <Card title={post.title ? 'Modifier la vidéo' : 'Nouvelle vidéo'} className="editor">
      <div className="form-grid">
        <label className="span-2">
          Titre / accroche
          <input value={p.title} onChange={(e) => set({ title: e.target.value })} placeholder="ex. 3 erreurs que tout le monde fait en cuisine" autoFocus />
        </label>
        <label>
          Compte
          <select value={p.accountId} onChange={(e) => set({ accountId: e.target.value })}>
            <option value="">Tous comptes</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </label>
        <label>
          Statut
          <select value={p.status} onChange={(e) => set({ status: e.target.value as PostStatus })}>
            {Object.entries(POST_STATUS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label className="span-2">
          Légende
          <textarea rows={3} value={p.caption} onChange={(e) => set({ caption: e.target.value })} />
        </label>
        <label className="span-2">
          Hashtags
          <input value={p.hashtags} onChange={(e) => set({ hashtags: e.target.value })} placeholder="#cuisine #recette" />
        </label>
        <label>
          Date et heure de publication
          <input type="datetime-local" value={p.scheduledAt} min={localDateTime(new Date(now))} onChange={(e) => set({ scheduledAt: e.target.value })} />
        </label>
        <div className="chips-field">
          <span className="muted small">Créneaux conseillés ({DAY_NAMES[day].toLowerCase()}) :</span>
          <div className="row wrap">
            {BEST_TIMES[day].map((t) => (
              <button
                key={t}
                className="chip"
                onClick={() => set({ scheduledAt: `${p.scheduledAt ? p.scheduledAt.slice(0, 10) : dateKey()}T${t}` })}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <label className="span-2">
          Lien de la vidéo publiée (pour suivre ses performances)
          <input value={p.videoUrl} onChange={(e) => set({ videoUrl: e.target.value })} placeholder="https://www.tiktok.com/@compte/video/…" />
        </label>
      </div>
      <div className="row">
        <button onClick={() => onSave(p)}>Enregistrer</button>
        <button className="secondary" onClick={onCancel}>Annuler</button>
        <span className="muted small">Une date remplie fait passer la vidéo en « Programmé ».</span>
      </div>
    </Card>
  )
}

function Calendar({ posts, onOpen, onNew }: { posts: Post[]; onOpen: (p: Post) => void; onNew: (date: string) => void }) {
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const days = useMemo(() => {
    const start = new Date(month)
    start.setDate(1 - ((month.getDay() + 6) % 7)) // lundi
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  }, [month])
  const today = dateKey()
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))

  return (
    <Card
      title={month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
      actions={
        <div className="row">
          <button className="icon" aria-label="Mois précédent" onClick={() => shift(-1)}><ChevronLeft size={18} /></button>
          <button className="icon" aria-label="Mois suivant" onClick={() => shift(1)}><ChevronRight size={18} /></button>
        </div>
      }
    >
      <div className="calendar">
        {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => (
          <div key={d} className="cal-head">{d}</div>
        ))}
        {days.map((d) => {
          const key = dateKey(d)
          const items = posts.filter((p) => p.scheduledAt.startsWith(key)).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
          return (
            <div key={key} className={`cal-day${d.getMonth() !== month.getMonth() ? ' other' : ''}${key === today ? ' today' : ''}`}>
              <button className="cal-num" onClick={() => onNew(key)} aria-label={`Ajouter une vidéo le ${key}`}>{d.getDate()}</button>
              {items.map((p) => (
                <button key={p.id} className={`cal-item ${p.status}`} onClick={() => onOpen(p)} title={p.title}>
                  {p.scheduledAt.slice(11)} {p.title || 'Sans titre'}
                </button>
              ))}
            </div>
          )
        })}
      </div>
    </Card>
  )
}
