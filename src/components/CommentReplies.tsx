import { useState } from 'react'
import { draftReplies, type Tone } from '../lib/generators'
import { callAI } from '../lib/ai'

export default function CommentReplies() {
  const [comment, setComment] = useState('')
  const [tone, setTone] = useState<Tone>('amical')
  const [replies, setReplies] = useState<string[]>([])
  const [copied, setCopied] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  const propose = async () => {
    setBusy(true)
    const ai = await callAI<{ replies: string[] }>('/api/replies', { comment, tone })
    setReplies(ai?.replies?.length ? ai.replies : draftReplies(comment, tone))
    setBusy(false)
  }

  const copy = async (i: number, text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(i)
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <section>
      <h2>Réponses aux commentaires</h2>
      <p className="muted">
        Répondre vite (dans la première heure) relance la vidéo et fidélise. Colle un commentaire, choisis un ton,
        puis personnalise le brouillon avant de le publier toi-même sur TikTok. Astuce : réponds aux meilleures
        questions en vidéo, c'est un excellent format.
      </p>
      <div className="form">
        <label>
          Commentaire reçu
          <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="ex. Tu utilises quelle appli pour monter ?" />
        </label>
        <div className="chips">
          {(['amical', 'pro', 'drole'] as Tone[]).map((t) => (
            <button key={t} className={t === tone ? 'chip active' : 'chip'} onClick={() => setTone(t)}>
              {{ amical: 'Amical', pro: 'Professionnel', drole: 'Drôle' }[t]}
            </button>
          ))}
        </div>
        <button onClick={propose} disabled={busy || !comment.trim()}>
          {busy ? 'Rédaction…' : 'Proposer des réponses'}
        </button>
      </div>
      <ul className="list">
        {replies.map((r, i) => (
          <li key={i}>
            <span className="grow">{r}</span>
            <button className="secondary" onClick={() => copy(i, r)}>{copied === i ? 'Copié ✓' : 'Copier'}</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
