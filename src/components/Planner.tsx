import { useState } from 'react'
import { BEST_TIMES, DAY_NAMES } from '../lib/bestTimes'
import { todayLocal as today, uid, useLocalState } from '../lib/storage'

interface Post {
  id: string
  date: string // AAAA-MM-JJ
  time: string
  title: string
  done: boolean
}



export default function Planner() {
  const [posts, setPosts] = useLocalState<Post[]>('posts', [])
  const [date, setDate] = useState(today)
  const [time, setTime] = useState('19:00')
  const [title, setTitle] = useState('')

  const dow = new Date(date + 'T12:00').getDay()
  const suggestions = BEST_TIMES[dow]

  const add = () => {
    if (!title.trim()) return
    setPosts([...posts, { id: uid(), date, time, title: title.trim(), done: false }])
    setTitle('')
  }

  const sorted = [...posts].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const weekCount = posts.filter((p) => {
    const d = (new Date(p.date).getTime() - new Date(today()).getTime()) / 86400000
    return d >= 0 && d < 7
  }).length

  return (
    <section>
      <h2>Planning de publication</h2>
      <p className="muted">
        La régularité compte plus que tout : vise 1 vidéo par jour, ou au minimum 3 à 5 par semaine.
        Cette semaine : <strong>{weekCount}</strong> vidéo(s) prévue(s).
      </p>
      <div className="form">
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Heure
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <div className="chips">
          <span className="muted">Créneaux conseillés le {DAY_NAMES[dow].toLowerCase()} :</span>
          {suggestions.map((t) => (
            <button key={t} className={t === time ? 'chip active' : 'chip'} onClick={() => setTime(t)}>
              {t}
            </button>
          ))}
        </div>
        <label>
          Vidéo
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ex. Recette pâtes 10 min" onKeyDown={(e) => e.key === 'Enter' && add()} />
        </label>
        <button onClick={add} disabled={!title.trim()}>
          Ajouter au planning
        </button>
      </div>
      <ul className="list">
        {sorted.map((p) => (
          <li key={p.id} className={p.done ? 'done' : ''}>
            <input
              type="checkbox"
              checked={p.done}
              onChange={() => setPosts(posts.map((x) => (x.id === p.id ? { ...x, done: !x.done } : x)))}
              aria-label="Publiée"
            />
            <span className="when">
              {DAY_NAMES[new Date(p.date + 'T12:00').getDay()].slice(0, 3)}. {p.date.split('-').reverse().join('/')} · {p.time}
            </span>
            <span className="grow">{p.title}</span>
            <button className="link" onClick={() => setPosts(posts.filter((x) => x.id !== p.id))}>
              Supprimer
            </button>
          </li>
        ))}
        {sorted.length === 0 && <li className="muted">Aucune vidéo planifiée pour l'instant.</li>}
      </ul>
    </section>
  )
}
