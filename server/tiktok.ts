// Connexion officielle TikTok (Login Kit for Web + Display API v2), sans base de données :
// le jeton de chaque utilisateur est gardé dans un cookie chiffré (AES-256-GCM, HttpOnly).
// Docs : https://developers.tiktok.com/docs/en/login-kit-web
//        https://developers.tiktok.com/docs/en/oauth-user-access-token-management
//        https://developers.tiktok.com/docs/en/tiktok-api-v2-get-user-info
//        https://developers.tiktok.com/docs/en/display-api-get-started
import crypto from 'node:crypto'

const AUTH_URL = 'https://www.tiktok.com/v2/auth/authorize/'
const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/'
const REVOKE_URL = 'https://open.tiktokapis.com/v2/oauth/revoke/'
const API = 'https://open.tiktokapis.com/v2'
const SCOPES = 'user.info.basic,user.info.stats,video.list'
const SESSION_COOKIE = 'tt_session'
const STATE_COOKIE = 'tt_state'

interface Token {
  access_token: string
  refresh_token: string
  expires_at: number
  refresh_expires_at: number
}

const env = () => ({
  clientKey: process.env.TIKTOK_CLIENT_KEY ?? '',
  clientSecret: process.env.TIKTOK_CLIENT_SECRET ?? '',
  redirectUri: process.env.TIKTOK_REDIRECT_URI ?? '',
  sessionSecret: process.env.SESSION_SECRET ?? process.env.TIKTOK_CLIENT_SECRET ?? '',
})

const configured = () => {
  const e = env()
  return Boolean(e.clientKey && e.clientSecret)
}

const redirectUri = (req: Request) => env().redirectUri || `${new URL(req.url).origin}/auth/tiktok/callback`

// --- Cookies chiffrés --------------------------------------------------------

const key = () => crypto.createHash('sha256').update(`tiktok-bot:${env().sessionSecret}`).digest()

function seal(data: unknown): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url')
}

function unseal<T>(value: string | undefined): T | null {
  if (!value) return null
  try {
    const buf = Buffer.from(value, 'base64url')
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12))
    decipher.setAuthTag(buf.subarray(12, 28))
    return JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8')) as T
  } catch {
    return null
  }
}

const getCookie = (req: Request, name: string) =>
  req.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1)

function cookie(req: Request, name: string, value: string, maxAge: number) {
  const secure = new URL(req.url).protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`
}

const json = (body: unknown, status = 200, setCookies: string[] = []) => {
  const headers = new Headers({ 'content-type': 'application/json' })
  setCookies.forEach((c) => headers.append('set-cookie', c))
  return new Response(JSON.stringify(body), { status, headers })
}

const redirect = (location: string, setCookies: string[] = []) => {
  const headers = new Headers({ location })
  setCookies.forEach((c) => headers.append('set-cookie', c))
  return new Response(null, { status: 302, headers })
}

// --- API TikTok -------------------------------------------------------------

async function requestToken(params: Record<string, string>): Promise<Token> {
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
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: now + data.expires_in * 1000,
    refresh_expires_at: now + data.refresh_expires_in * 1000,
  }
}

async function api(token: Token, path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token.access_token}`, 'content-type': 'application/json' },
  })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (await res.json()) as any
  if (data.error && data.error.code !== 'ok') throw new Error(`TikTok : ${data.error.message || data.error.code}`)
  return data.data
}

async function fetchStats(token: Token) {
  const userFields = 'open_id,display_name,avatar_url,follower_count,following_count,likes_count,video_count'
  const { user } = await api(token, `/user/info/?fields=${userFields}`)
  const videoFields =
    'id,title,video_description,create_time,cover_image_url,share_url,view_count,like_count,comment_count,share_count'
  const videos: unknown[] = []
  let cursor: number | undefined
  // Jusqu'à 60 vidéos récentes (3 pages de 20).
  for (let page = 0; page < 3; page++) {
    const data = await api(token, `/video/list/?fields=${videoFields}`, {
      method: 'POST',
      body: JSON.stringify(cursor ? { max_count: 20, cursor } : { max_count: 20 }),
    })
    videos.push(...(data.videos ?? []))
    if (!data.has_more) break
    cursor = data.cursor
  }
  return { user, videos }
}

// --- Routes -----------------------------------------------------------------

/** Gère les routes TikTok. Renvoie null si l'URL n'est pas pour ce module. */
export async function handleTikTok(req: Request): Promise<Response | null> {
  const { pathname, searchParams } = new URL(req.url)
  const e = env()
  const year = 365 * 24 * 3600

  if (pathname === '/auth/tiktok') {
    if (!configured()) return json({ error: 'TikTok non configuré (variables TIKTOK_CLIENT_KEY et TIKTOK_CLIENT_SECRET)' }, 500)
    const state = crypto.randomBytes(16).toString('hex')
    const q = new URLSearchParams({
      client_key: e.clientKey,
      scope: SCOPES,
      response_type: 'code',
      redirect_uri: redirectUri(req),
      state,
    })
    return redirect(`${AUTH_URL}?${q}`, [cookie(req, STATE_COOKIE, state, 600)])
  }

  if (pathname === '/auth/tiktok/callback') {
    const state = searchParams.get('state')
    const code = searchParams.get('code')
    const clearState = cookie(req, STATE_COOKIE, '', 0)
    if (!state || state !== getCookie(req, STATE_COOKIE)) return redirect('/?tiktok=state', [clearState])
    if (!code) return redirect(`/?tiktok=${encodeURIComponent(searchParams.get('error') ?? 'refus')}`, [clearState])
    try {
      const token = await requestToken({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(req) })
      return redirect('/?tiktok=ok#stats', [clearState, cookie(req, SESSION_COOKIE, seal(token), year)])
    } catch (err) {
      console.error(err)
      return redirect('/?tiktok=token', [clearState])
    }
  }

  if (pathname === '/api/tiktok/status') {
    const token = unseal<Token>(getCookie(req, SESSION_COOKIE))
    return json({ configured: configured(), connected: Boolean(token && token.refresh_expires_at > Date.now()) })
  }

  if (pathname === '/api/tiktok/stats') {
    let token = unseal<Token>(getCookie(req, SESSION_COOKIE))
    if (!token) return json({ error: 'Non connecté à TikTok' }, 401)
    const setCookies: string[] = []
    try {
      if (Date.now() > token.expires_at - 60_000) {
        if (Date.now() > token.refresh_expires_at) throw new Error('Session TikTok expirée, reconnecte-toi')
        token = await requestToken({ grant_type: 'refresh_token', refresh_token: token.refresh_token })
        setCookies.push(cookie(req, SESSION_COOKIE, seal(token), year))
      }
      return json(await fetchStats(token), 200, setCookies)
    } catch (err) {
      return json({ error: (err as Error).message }, 401, [cookie(req, SESSION_COOKIE, '', 0)])
    }
  }

  if (pathname === '/api/tiktok/logout' && req.method === 'POST') {
    const token = unseal<Token>(getCookie(req, SESSION_COOKIE))
    if (token) {
      // Révoque le jeton côté TikTok (best effort).
      await fetch(REVOKE_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_key: e.clientKey, client_secret: e.clientSecret, token: token.access_token }),
      }).catch(() => {})
    }
    return json({ ok: true }, 200, [cookie(req, SESSION_COOKIE, '', 0)])
  }

  return null
}
