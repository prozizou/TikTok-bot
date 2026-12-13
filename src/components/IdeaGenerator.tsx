import { useState } from 'react'
import { generateIdeas, type Idea } from '../lib/generators'
import { useLocalState } from '../lib/storage'
import { callAI } from '../lib/ai'

export default function IdeaGenerator({ onAdd }: { onAdd?: (idea: Idea) => void }) {
  const [niche, setNiche] = useLocalState('niche', '')
  const [sujet, setSujet] = useState('')
  const [motsCles, setMotsCles] = useState('')
  const [ideas, setIdeas] = useState<Idea[]>([])
  const [copied, setCopied] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [source, setSource] = useState('')

  // Essaie l'IA (serveur local), sinon les modèles hors ligne.
  const generate = async () => {
    setBusy(true)
    const ai = await callAI<{ ideas: Idea[] }>('/api/ideas', { niche, sujet, motsCles })
    setIdeas(ai?.ideas?.length ? ai.ideas : generateIdeas(niche, sujet, motsCles))
    setSource(ai?.ideas?.length ? 'Idées générées par l’IA' : 'Idées générées par modèles (lance le serveur pour l’IA)')
    setBusy(false)
  }

  const copy = async (i: number, idea: Idea) => {
    await navigator.clipboard.writeText(`${idea.caption}\n\n${idea.hashtags.join(' ')}`)
    setCopied(i)
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <div>
      <p className="muted">
        Décris ta niche et ton sujet : l'outil propose des accroches (les 2 premières secondes comptent le plus),
        un format, une légende avec appel à l'action et des hashtags ciblés.
      </p>
      <div className="form">
        <label>
          Niche
          <input value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="ex. cuisine, fitness, tech" />
        </label>
        <label>
          Sujet de la vidéo
          <input value={sujet} onChange={(e) => setSujet(e.target.value)} placeholder="ex. recettes en 10 minutes" />
        </label>
        <label>
          Mots-clés (séparés par des virgules)
          <input value={motsCles} onChange={(e) => setMotsCles(e.target.value)} placeholder="ex. rapide, étudiant" />
        </label>
        <button onClick={generate} disabled={busy || (!niche && !sujet)}>
          {busy ? 'Génération…' : 'Générer 5 idées'}
        </button>
      </div>
      {source && <p className="muted small">{source}</p>}
      <div className="cards">
        {ideas.map((idea, i) => (
          <article key={i} className="card">
            <strong>🎣 {idea.hook}</strong>
            <p className="muted">Format : {idea.format}</p>
            <pre>{idea.caption}</pre>
            <p className="tags">{idea.hashtags.join(' ')}</p>
            <div className="row">
              <button className="secondary" onClick={() => copy(i, idea)}>
                {copied === i ? 'Copié ✓' : 'Copier'}
              </button>
              {onAdd && (
                <button className="secondary" onClick={() => onAdd(idea)}>
                  Ajouter aux brouillons
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
