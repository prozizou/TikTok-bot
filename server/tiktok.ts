// Connexion officielle TikTok (Login Kit for Web + Display API v2).
// Docs : https://developers.tiktok.com/docs/en/login-kit-web
//        https://developers.tiktok.com/docs/en/oauth-user-access-token-management
//        https://developers.tiktok.com/docs/en/tiktok-api-v2-get-user-info
//        https://developers.tiktok.com/docs/en/display-api-get-started
import crypto from 'node:crypto'
import fs from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'

const AUTH_URL = 'https://www.tiktok.com/v2/auth/authorize/'
const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/'
const API = 'https://open.tiktokapis.com/v2'
const SCOPES = 'user.info.basic,user.info.stats,video.list'
const TOKEN_FILE = '.tiktok-token.json' // ignoré par git

interface Token {
  access_token: string
  refresh_token: string
  expires_at: number
  refresh_expires_at: number
  open_id: string
}

const env = () => ({
  clientKey: process.env.TIKTOK_CLIENT_KEY ?? '',
  clientSecret: process.env.TIKTOK_CLIENT_SECRET ?? '',
  redirectUri: process.env.TIKTOK_REDIRECT_URI ?? '',
  appUrl: process.env.APP_URL ?? 'http://localhost:5173',
})

export const tiktokConfigured = () => {
  const e = env()
  return Boolean(e.clientKey && e.clientSecret && e.redirectUri)
}

let token: Token | null = (() => {
  try {
    return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')) as Token
  } catch {
    return null
  }
})()

const saveToken = (t: Token | null) => {
  token = t
  if (t) fs.writeFileSync(TOKEN_FILE, JSON.stringify(t), { mode: 0o600 })
  else fs.rmSync(TOKEN_FILE, { force: true })
}

const pendingStates = new Map<string, number>()

async function requestToken(params: Record<string, string>) {
  const e = env()
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: e.clientKey, client_secret: e.clientSecret, ...params }),
  })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (await res.json()) as any
  if (!res.ok || !data.access_token) throw new Error(data.error_description || data.error || 'Échec de la connexion TikTok')
  const now = Date.now()
  saveToken({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: now + data.expires_in * 1000,
    refresh_expires_at: now + data.refresh_expires_in * 1000,
    open_id: data.open_id,
  })
}

async function accessToken() {
  if (!token) throw new Error('Non connecté à TikTok')
  if (Date.now() > token.expires_at - 60_000) {
    if (Date.now() > token.refresh_expires_at) {
      saveToken(null)
      throw new Error('Session TikTok expirée, reconnecte-toi')
    }
    await requestToken({ grant_type: 'refresh_token', refresh_token: token.refresh_token })
  }
  return token!.access_token
}

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json', ...init.headers },
  })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (await res.json()) as any
  if (data.error && data.error.code !== 'ok') throw new Error(`TikTok : ${data.error.message || data.error.code}`)
  return data.data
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

async function fetchStats() {
  const userFields = 'open_id,display_name,avatar_url,follower_count,following_count,likes_count,video_count'
  const { user } = await api(`/user/info/?fields=${userFields}`)
  const videoFields = 'id,title,video_description,create_time,cover_image_url,share_url,view_count,like_count,comment_count,share_count'
  const videos: TikTokVideo[] = []
  let cursor: number | undefined
  // Jusqu'à 60 vidéos récentes (3 pages de 20).
  for (let page = 0; page < 3; page++) {
    const data = await api(`/video/list/?fields=${videoFields}`, {
      method: 'POST',
      body: JSON.stringify(cursor ? { max_count: 20, cursor } : { max_count: 20 }),
    })
    videos.push(...(data.videos ?? []))
    if (!data.has_more) break
    cursor = data.cursor
  }
  return { user, videos }
}

const json = (res: ServerResponse, status: number, body: unknown) =>
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))

/** Gère les routes TikTok. Renvoie false si l'URL n'est pas pour nous. */
export async function handleTikTok(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const e = env()

  if (url.pathname === '/auth/tiktok') {
    if (!tiktokConfigured()) return json(res, 500, { error: 'TikTok non configuré (voir .env)' }), true
    const state = crypto.randomBytes(16).toString('hex')
    pendingStates.set(state, Date.now())
    const q = new URLSearchParams({
      client_key: e.clientKey,
      scope: SCOPES,
      response_type: 'code',
      redirect_uri: e.redirectUri,
      state,
    })
    res.writeHead(302, { location: `${AUTH_URL}?${q}` }).end()
    return true
  }

  if (url.pathname === '/auth/tiktok/callback') {
    const state = url.searchParams.get('state') ?? ''
    const code = url.searchParams.get('code')
    const issued = pendingStates.get(state)
    pendingStates.delete(state)
    let result = 'ok'
    if (!issued || Date.now() - issued > 10 * 60_000) result = 'state'
    else if (!code) result = url.searchParams.get('error') ?? 'refus'
    else {
      try {
        await requestToken({ grant_type: 'authorization_code', code, redirect_uri: e.redirectUri })
      } catch (err) {
        console.error(err)
        result = 'token'
      }
    }
    res.writeHead(302, { location: `${e.appUrl}/?tiktok=${encodeURIComponent(result)}` }).end()
    return true
  }

  if (url.pathname === '/api/tiktok/status') {
    return json(res, 200, { configured: tiktokConfigured(), connected: Boolean(token) }), true
  }

  if (url.pathname === '/api/tiktok/stats') {
    try {
      return json(res, 200, await fetchStats()), true
    } catch (err) {
      return json(res, 401, { error: (err as Error).message }), true
    }
  }

  if (url.pathname === '/api/tiktok/logout' && req.method === 'POST') {
    if (token) {
      // Révoque le jeton côté TikTok (best effort).
      await fetch('https://open.tiktokapis.com/v2/oauth/revoke/', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_key: e.clientKey, client_secret: e.clientSecret, token: token.access_token }),
      }).catch(() => {})
    }
    saveToken(null)
    return json(res, 200, { ok: true }), true
  }

  return false
}
