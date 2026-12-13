import { useEffect, useState } from 'react'

export interface TikTokUser {
  display_name: string
  avatar_url: string
  follower_count: number
  following_count: number
  likes_count: number
  video_count: number
}

export interface TikTokVideo {
  id: string
  title: string
  video_description: string
  create_time: number
  cover_image_url: string
  share_url: string
  view_count: number
  like_count: number
  comment_count: number
  share_count: number
}

export interface TikTokStats {
  user: TikTokUser
  videos: TikTokVideo[]
}

type Status = 'loading' | 'offline' | 'unconfigured' | 'disconnected' | 'connected'

const fmt = (n: number) => n.toLocaleString('fr-FR')
const rate = (v: TikTokVideo) => (v.view_count ? ((v.like_count + v.comment_count + v.share_count) / v.view_count) * 100 : 0)

const CALLBACK_MESSAGES: Record<string, string> = {
  ok: 'Compte TikTok connecté ✓',
  state: 'La connexion a expiré, réessaie.',
  token: "TikTok a refusé l'échange du code. Vérifie la clé, le secret et l'URL de redirection.",
  access_denied: 'Tu as refusé l’autorisation sur TikTok.',
}

export default function TikTokConnect({ onSync }: { onSync: (s: TikTokStats) => void }) {
  const [status, setStatus] = useState<Status>('loading')
  const [stats, setStats] = useState<TikTokStats | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(() => {
    const r = new URLSearchParams(location.search).get('tiktok')
    return r ? (CALLBACK_MESSAGES[r] ?? `Connexion impossible (${r}).`) : ''
  })

  const sync = async () => {
    setBusy(true)
    try {
      const res = await fetch('/api/tiktok/stats')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setStats(data)
      onSync(data)
      setMessage(`Stats importées à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`)
    } catch (err) {
      setMessage((err as Error).message)
      setStatus('disconnected')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (location.search.includes('tiktok=')) history.replaceState(null, '', location.pathname + location.hash)
    fetch('/api/tiktok/status')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((s: { configured: boolean; connected: boolean }) => {
        setStatus(!s.configured ? 'unconfigured' : s.connected ? 'connected' : 'disconnected')
        // Import automatique dès que le compte est connecté.
        if (s.configured && s.connected) void sync()
      })
      .catch(() => setStatus('offline'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const logout = async () => {
    await fetch('/api/tiktok/logout', { method: 'POST' })
    setStats(null)
    setStatus('disconnected')
    setMessage('Compte déconnecté.')
  }

  const top = stats ? [...stats.videos].sort((a, b) => b.view_count - a.view_count).slice(0, 10) : []

  return (
    <div className="connect">
      {status === 'loading' && <p className="muted">Vérification de la connexion TikTok…</p>}
      {status === 'offline' && (
        <p className="muted">
          Import automatique indisponible : lance le serveur avec <code>npm run server</code> (voir le guide
          dans le README). En attendant, tu peux saisir tes chiffres à la main ci-dessous.
        </p>
      )}
      {status === 'unconfigured' && (
        <p className="muted">
          Le serveur tourne mais TikTok n'est pas configuré : remplis <code>TIKTOK_CLIENT_KEY</code>,{' '}
          <code>TIKTOK_CLIENT_SECRET</code> et <code>TIKTOK_REDIRECT_URI</code> dans le fichier <code>.env</code>.
        </p>
      )}
      {status === 'disconnected' && (
        <div className="chips">
          <a className="button" href="/auth/tiktok">Connecter mon compte TikTok</a>
          <span className="muted small">Connexion officielle TikTok, en lecture seule.</span>
        </div>
      )}
      {status === 'connected' && (
        <div className="profile">
          {stats && <img src={stats.user.avatar_url} alt="" width={48} height={48} />}
          <div className="grow">
            <strong>{stats?.user.display_name ?? 'Compte connecté'}</strong>
            {stats && (
              <div className="muted small">
                {fmt(stats.user.follower_count)} abonnés · {fmt(stats.user.likes_count)} j'aime · {fmt(stats.user.video_count)} vidéos
              </div>
            )}
          </div>
          <button onClick={sync} disabled={busy}>{busy ? 'Import…' : 'Synchroniser'}</button>
          <button className="link" onClick={logout}>Déconnecter</button>
        </div>
      )}
      {message && <p className="small">{message}</p>}

      {top.length > 0 && (
        <>
          <h3>Tes meilleures vidéos récentes</h3>
          <div className="scroll">
            <table>
              <thead>
                <tr><th>Vidéo</th><th>Vues</th><th>J'aime</th><th>Comm.</th><th>Partages</th><th>Engag.</th></tr>
              </thead>
              <tbody>
                {top.map((v) => (
                  <tr key={v.id}>
                    <td className="video">
                      <a href={v.share_url} target="_blank" rel="noreferrer">
                        {v.title || v.video_description || 'Sans titre'}
                      </a>
                      <div className="muted small">{new Date(v.create_time * 1000).toLocaleDateString('fr-FR')}</div>
                    </td>
                    <td>{fmt(v.view_count)}</td><td>{fmt(v.like_count)}</td><td>{fmt(v.comment_count)}</td>
                    <td>{fmt(v.share_count)}</td><td>{rate(v).toFixed(1)} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">
            Astuce : regarde les points communs de tes 3 meilleures vidéos (accroche, format, durée, heure) et refais-en
            des variantes.
          </p>
        </>
      )}
    </div>
  )
}
