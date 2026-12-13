// Modèle de données de la plateforme et accès aux magasins persistants.
import { dateKey, getStore, setStore, useStore } from './storage'
import { log } from './log'

export interface Account {
  id: string
  source: 'tiktok' | 'manuel'
  name: string
  avatar?: string
  niche: string
  status: 'ok' | 'erreur' | 'expire' | 'manuel'
  lastSync?: number
  lastError?: string
}

export interface Snapshot {
  accountId: string
  date: string // AAAA-MM-JJ
  followers: number
  following?: number
  totalLikes?: number // j'aime cumulés du profil
  videoCount?: number
  views: number // vidéos récentes
  likes: number
  comments: number
  shares: number
}

export interface Video {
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

export type PostStatus = 'idee' | 'brouillon' | 'pret' | 'programme' | 'publie'

export interface Post {
  id: string
  accountId: string
  title: string
  caption: string
  hashtags: string
  status: PostStatus
  scheduledAt: string // AAAA-MM-JJTHH:mm, vide si non planifié
  videoUrl: string
  reminded?: boolean
  createdAt: number
}

export interface Target {
  id: string
  handle: string
  niche: string
  followers: number
  score: number // pertinence 1 à 5
  status: 'a-voir' | 'interagi' | 'suivi' | 'ignore'
  notes: string
  addedAt: number
  lastAction?: number
}

export interface Limits {
  likes: number
  comments: number
  follows: number
  minSeconds: number
}

export interface ActionLog {
  ts: number
  kind: 'like' | 'comment' | 'follow'
  targetId: string
}

export const DEFAULT_LIMITS: Limits = { likes: 100, comments: 30, follows: 30, minSeconds: 20 }

export const POST_STATUS: Record<PostStatus, string> = {
  idee: 'Idée',
  brouillon: 'Brouillon',
  pret: 'Prêt',
  programme: 'Programmé',
  publie: 'Publié',
}

export const useAccounts = () => useStore<Account[]>('accounts', [])
export const useSnapshots = () => useStore<Snapshot[]>('snapshots', migrateLegacyStats())
export const usePosts = () => useStore<Post[]>('posts-v2', migrateLegacyPosts())
export const useTargets = () => useStore<Target[]>('targets-v2', migrateLegacyTargets())
export const useLimits = () => useStore<Limits>('limits', DEFAULT_LIMITS)
export const useActions = () => useStore<ActionLog[]>('engagement-actions', [])
export const useVideos = (accountId: string) => useStore<Video[]>(`videos:${accountId}`, [])

export const engagement = (s?: Pick<Snapshot, 'views' | 'likes' | 'comments' | 'shares'>) =>
  s && s.views ? ((s.likes + s.comments + s.shares) / s.views) * 100 : 0

// --- Migration depuis la première version de l'app -----------------------------

function readLegacy<T>(key: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]') as T[]
  } catch {
    return []
  }
}

function migrateLegacyStats(): Snapshot[] {
  const old = readLegacy<Omit<Snapshot, 'accountId'>>('stats')
  if (old.length) ensureManualAccount()
  return old.map((e) => ({ ...e, accountId: 'manuel' }))
}

function migrateLegacyPosts(): Post[] {
  return readLegacy<{ id: string; date: string; time: string; title: string; done: boolean }>('posts').map((p) => ({
    id: p.id,
    accountId: '',
    title: p.title,
    caption: '',
    hashtags: '',
    status: p.done ? 'publie' : 'programme',
    scheduledAt: `${p.date}T${p.time}`,
    videoUrl: '',
    createdAt: Date.now(),
  }))
}

function migrateLegacyTargets(): Target[] {
  return readLegacy<{ id: string; label: string; note: string }>('targets').map((t) => ({
    id: t.id,
    handle: t.label,
    niche: '',
    followers: 0,
    score: 3,
    status: 'a-voir',
    notes: t.note,
    addedAt: Date.now(),
  }))
}

export function ensureManualAccount() {
  const accounts = getStore<Account[]>('accounts', [])
  if (!accounts.some((a) => a.id === 'manuel')) {
    setStore<Account[]>('accounts', [...accounts, { id: 'manuel', source: 'manuel', name: 'Saisie manuelle', niche: '', status: 'manuel' }], [])
  }
}

// --- API serveur --------------------------------------------------------------

export interface ServerStatus {
  reachable: boolean
  configured: boolean
  accounts: { id: string; expired: boolean }[]
}

export async function fetchServerStatus(): Promise<ServerStatus> {
  try {
    const res = await fetch('/api/tiktok/status')
    if (!res.ok) throw new Error()
    const data = await res.json()
    return { reachable: true, configured: data.configured, accounts: data.accounts ?? [] }
  } catch {
    return { reachable: false, configured: false, accounts: [] }
  }
}

/** Ajoute les comptes connectés côté serveur à la liste locale et met à jour leur statut. */
export function mergeServerAccounts(status: ServerStatus) {
  if (!status.reachable) return
  setStore<Account[]>(
    'accounts',
    (prev) => {
      const next = prev.map((a) => {
        if (a.source !== 'tiktok') return a
        const s = status.accounts.find((x) => x.id === a.id)
        if (!s) return { ...a, status: 'expire' as const, lastError: 'Plus connecté sur ce navigateur' }
        return s.expired ? { ...a, status: 'expire' as const } : a
      })
      for (const s of status.accounts) {
        if (!next.some((a) => a.id === s.id)) {
          next.push({ id: s.id, source: 'tiktok', name: 'Compte TikTok', niche: '', status: s.expired ? 'expire' : 'ok' })
          log.succes('Comptes', 'Nouveau compte TikTok connecté')
        }
      }
      return next
    },
    [],
  )
}

/** Importe les stats d'un compte TikTok : profil, vidéos récentes, et une ligne d'historique pour aujourd'hui. */
export async function syncAccount(accountId: string): Promise<void> {
  const update = (patch: Partial<Account>) =>
    setStore<Account[]>('accounts', (prev) => prev.map((a) => (a.id === accountId ? { ...a, ...patch } : a)), [])
  const res = await fetch(`/api/tiktok/stats?account=${encodeURIComponent(accountId)}`)
  const data = await res.json().catch(() => ({ error: `Erreur ${res.status}` }))
  if (!res.ok) {
    update({ status: res.status === 401 ? 'expire' : 'erreur', lastError: data.error })
    throw new Error(data.error ?? `Erreur ${res.status}`)
  }
  const { user, videos } = data as { user: Record<string, unknown>; videos: Video[] }
  const sum = (k: keyof Video) => videos.reduce((a, v) => a + (Number(v[k]) || 0), 0)
  const snap: Snapshot = {
    accountId,
    date: dateKey(),
    followers: Number(user.follower_count) || 0,
    following: Number(user.following_count) || 0,
    totalLikes: Number(user.likes_count) || 0,
    videoCount: Number(user.video_count) || 0,
    views: sum('view_count'),
    likes: sum('like_count'),
    comments: sum('comment_count'),
    shares: sum('share_count'),
  }
  setStore<Snapshot[]>('snapshots', (prev) => [...prev.filter((s) => !(s.accountId === accountId && s.date === snap.date)), snap], [])
  setStore<Video[]>(`videos:${accountId}`, videos, [])
  update({
    name: String(user.display_name ?? 'Compte TikTok'),
    avatar: String(user.avatar_url ?? ''),
    status: 'ok',
    lastSync: Date.now(),
    lastError: undefined,
  })
}

export async function disconnectAccount(accountId: string) {
  await fetch(`/api/tiktok/logout?account=${encodeURIComponent(accountId)}`, { method: 'POST' }).catch(() => {})
  setStore<Account[]>('accounts', (prev) => prev.filter((a) => a.id !== accountId), [])
  log.info('Comptes', 'Compte TikTok déconnecté')
}

/** Identifiant de vidéo TikTok extrait d'un lien (…/video/1234…). */
export const videoIdFromUrl = (url: string) => url.match(/video\/(\d+)/)?.[1] ?? ''
