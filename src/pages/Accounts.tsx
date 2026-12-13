import { useEffect, useState } from 'react'
import { RefreshCw, LogOut, Plus } from 'lucide-react'
import { Card, PageHeader } from '../components/ui'
import { disconnectAccount, ensureManualAccount, fetchServerStatus, mergeServerAccounts, syncAccount, useAccounts, useSnapshots, type ServerStatus } from '../lib/data'
import { fmt, fmtTime } from '../lib/storage'
import { log } from '../lib/log'

const CALLBACK: Record<string, string> = {
  ok: 'Compte TikTok connecté.',
  state: 'La connexion a expiré, réessaie.',
  token: "TikTok a refusé l'échange du code : vérifie la clé, le secret et l'URL de redirection.",
  access_denied: 'Autorisation refusée sur TikTok.',
  limite: 'Limite de 10 comptes atteinte.',
}

const STATUS_LABEL = { ok: 'Actif', erreur: 'Erreur', expire: 'À reconnecter', manuel: 'Manuel' }

export default function Accounts() {
  const [accounts, setAccounts] = useAccounts()
  const [snapshots] = useSnapshots()
  const [server, setServer] = useState<ServerStatus | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState(() => {
    const r = new URLSearchParams(location.search).get('tiktok')
    return r ? (CALLBACK[r] ?? `Connexion impossible (${r}).`) : ''
  })

  const sync = async (id: string) => {
    setBusy(id)
    try {
      await syncAccount(id)
      log.succes('Comptes', 'Stats synchronisées')
      setMessage('Stats synchronisées.')
    } catch (err) {
      log.erreur('Comptes', (err as Error).message)
      setMessage((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const newId = params.get('account')
    if (params.has('tiktok')) history.replaceState(null, '', location.pathname + location.hash)
    fetchServerStatus().then((s) => {
      setServer(s)
      mergeServerAccounts(s)
      if (newId) void sync(newId)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const latest = (id: string) => snapshots.filter((s) => s.accountId === id).sort((a, b) => a.date.localeCompare(b.date)).at(-1)

  return (
    <>
      <PageHeader
        title="Comptes"
        intro="Connecte un ou plusieurs comptes TikTok avec la connexion officielle (lecture seule). Pour ajouter un autre compte, connecte-toi avec lui sur l’écran TikTok."
        actions={
          server?.configured ? (
            <a className="button" href="/auth/tiktok">
              <Plus size={16} /> Connecter un compte TikTok
            </a>
          ) : null
        }
      />
      {message && <p className="notice">{message}</p>}
      {server && !server.reachable && (
        <p className="notice warn">Serveur injoignable : la connexion TikTok n’est pas disponible ici. Tu peux quand même utiliser un profil manuel.</p>
      )}
      {server?.reachable && !server.configured && (
        <p className="notice warn">
          TikTok n’est pas encore configuré sur le serveur : ajoute <code>TIKTOK_CLIENT_KEY</code>, <code>TIKTOK_CLIENT_SECRET</code> et <code>SESSION_SECRET</code> (voir le README).
        </p>
      )}

      <div className="grid-cards">
        {accounts.map((a) => {
          const s = latest(a.id)
          return (
            <Card key={a.id} className="account">
              <div className="account-head">
                {a.avatar ? <img src={a.avatar} alt="" width={44} height={44} /> : <div className="avatar">{a.name.slice(0, 1)}</div>}
                <div className="grow">
                  <input className="bare" value={a.name} aria-label="Nom du compte" onChange={(e) => setAccounts((prev) => prev.map((x) => (x.id === a.id ? { ...x, name: e.target.value } : x)))} />
                  <span className={`badge ${a.status}`}>{STATUS_LABEL[a.status]}</span>
                </div>
              </div>
              <label>
                Niche
                <input value={a.niche} placeholder="ex. cuisine rapide" onChange={(e) => setAccounts((prev) => prev.map((x) => (x.id === a.id ? { ...x, niche: e.target.value } : x)))} />
              </label>
              {s && (
                <div className="mini-stats">
                  <div><strong>{fmt(s.followers)}</strong><span>abonnés</span></div>
                  <div><strong>{fmt(s.totalLikes ?? s.likes)}</strong><span>j’aime</span></div>
                  <div><strong>{fmt(s.videoCount ?? 0)}</strong><span>vidéos</span></div>
                </div>
              )}
              <p className="muted small">
                {a.source === 'manuel'
                  ? 'Chiffres saisis à la main dans Statistiques.'
                  : a.lastSync
                    ? `Dernière synchro : ${fmtTime(a.lastSync)}`
                    : 'Jamais synchronisé'}
                {a.lastError && a.status !== 'ok' && <><br />{a.lastError}</>}
              </p>
              <div className="row">
                {a.source === 'tiktok' && a.status !== 'expire' && (
                  <button className="secondary" onClick={() => sync(a.id)} disabled={busy === a.id}>
                    <RefreshCw size={15} className={busy === a.id ? 'spin' : ''} /> Synchroniser
                  </button>
                )}
                {a.source === 'tiktok' && a.status === 'expire' && server?.configured && (
                  <a className="button" href="/auth/tiktok">Reconnecter</a>
                )}
                {a.source === 'tiktok' ? (
                  <button className="link" onClick={() => disconnectAccount(a.id)}>
                    <LogOut size={15} /> Déconnecter
                  </button>
                ) : (
                  <button className="link" onClick={() => setAccounts((prev) => prev.filter((x) => x.id !== a.id))}>Retirer</button>
                )}
              </div>
            </Card>
          )
        })}
        {!accounts.some((a) => a.id === 'manuel') && (
          <button className="card add-card" onClick={ensureManualAccount}>
            <Plus /> Ajouter un profil manuel
            <span className="muted small">Pour suivre un compte sans connexion TikTok.</span>
          </button>
        )}
      </div>
    </>
  )
}
