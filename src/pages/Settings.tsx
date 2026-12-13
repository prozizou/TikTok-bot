import { useRef, useState } from 'react'
import { Card, PageHeader } from '../components/ui'
import { DEFAULT_LIMITS, useLimits } from '../lib/data'
import { useStore } from '../lib/storage'
import { log } from '../lib/log'

export type Theme = 'system' | 'light' | 'dark'

export default function Settings() {
  const [theme, setTheme] = useStore<Theme>('theme', 'system')
  const [limits, setLimits] = useLimits()
  const [perm, setPerm] = useState(() => ('Notification' in window ? Notification.permission : 'denied'))
  const file = useRef<HTMLInputElement>(null)

  const exportData = () => {
    const data: Record<string, unknown> = {}
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!
      data[k] = JSON.parse(localStorage.getItem(k) ?? 'null')
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = 'sauvegarde-tiktok-bot.json'
    a.click()
  }

  const importData = async (f: File) => {
    try {
      const data = JSON.parse(await f.text()) as Record<string, unknown>
      Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)))
      log.succes('Réglages', 'Sauvegarde importée')
      location.reload()
    } catch {
      alert('Fichier de sauvegarde invalide.')
    }
  }

  return (
    <>
      <PageHeader title="Réglages" />
      <Card title="Apparence">
        <div className="row wrap">
          {(['system', 'light', 'dark'] as const).map((t) => (
            <button key={t} className={theme === t ? 'chip active' : 'chip'} onClick={() => setTheme(t)}>
              {{ system: 'Comme le système', light: 'Clair', dark: 'Sombre' }[t]}
            </button>
          ))}
        </div>
      </Card>

      <Card title="Limites de sécurité (session d’engagement)">
        <p className="muted small">
          Des limites basses protègent ton compte : TikTok surveille les rafales d’actions, même faites à la main. Par défaut : {DEFAULT_LIMITS.likes} j’aime, {DEFAULT_LIMITS.comments} commentaires et {DEFAULT_LIMITS.follows} abonnements par jour.
        </p>
        <div className="form-grid four">
          <label>J’aime par jour<input type="number" min={0} max={300} value={limits.likes} onChange={(e) => setLimits({ ...limits, likes: Number(e.target.value) })} /></label>
          <label>Commentaires par jour<input type="number" min={0} max={100} value={limits.comments} onChange={(e) => setLimits({ ...limits, comments: Number(e.target.value) })} /></label>
          <label>Abonnements par jour<input type="number" min={0} max={100} value={limits.follows} onChange={(e) => setLimits({ ...limits, follows: Number(e.target.value) })} /></label>
          <label>Secondes min. entre deux actions<input type="number" min={5} max={600} value={limits.minSeconds} onChange={(e) => setLimits({ ...limits, minSeconds: Number(e.target.value) })} /></label>
        </div>
      </Card>

      <Card title="Notifications">
        <p className="muted small">Pour recevoir les rappels de publication et de session même quand l’onglet est en arrière-plan.</p>
        {perm === 'granted' ? (
          <p className="up">Notifications activées.</p>
        ) : (
          <button className="secondary" onClick={async () => setPerm(await Notification.requestPermission())} disabled={perm === 'denied' && !('Notification' in window)}>
            Activer les notifications
          </button>
        )}
      </Card>

      <Card title="Données">
        <p className="muted small">Tes données (stats, contenus, listes, journal) sont stockées dans ce navigateur. Exporte-les pour les sauvegarder ou les passer sur un autre appareil.</p>
        <div className="row wrap">
          <button className="secondary" onClick={exportData}>Exporter une sauvegarde</button>
          <button className="secondary" onClick={() => file.current?.click()}>Importer une sauvegarde</button>
          <input ref={file} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
          <button
            className="link danger"
            onClick={() => {
              if (confirm('Effacer toutes les données de ce navigateur ?')) {
                localStorage.clear()
                location.reload()
              }
            }}
          >
            Tout effacer
          </button>
        </div>
      </Card>
    </>
  )
}
