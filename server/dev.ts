// Serveur local pour le développement (`npm run server`), même code que sur Vercel.
import http from 'node:http'
import { handle } from './app.js'

try {
  process.loadEnvFile('.env')
} catch {
  // pas de fichier .env : on utilise les variables d'environnement
}

const PORT = Number(process.env.PORT ?? 8787)

http
  .createServer(async (req, res) => {
    const host = req.headers['x-forwarded-host'] ?? req.headers.host ?? `localhost:${PORT}`
    const proto = req.headers['x-forwarded-proto'] ?? 'http'
    const chunks: Buffer[] = []
    for await (const c of req) chunks.push(c as Buffer)
    const request = new Request(`${proto}://${host}${req.url}`, {
      method: req.method,
      headers: Object.entries(req.headers).flatMap(([k, v]) =>
        v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x) => [k, x] as [string, string]),
      ),
      body: ['GET', 'HEAD'].includes(req.method ?? 'GET') ? undefined : Buffer.concat(chunks),
    })
    const response = await handle(request)
    const headers: Record<string, string | string[]> = {}
    response.headers.forEach((v, k) => {
      if (k !== 'set-cookie') headers[k] = v
    })
    const cookies = response.headers.getSetCookie()
    if (cookies.length) headers['set-cookie'] = cookies
    res.writeHead(response.status, headers).end(Buffer.from(await response.arrayBuffer()))
  })
  .listen(PORT, () => console.log(`Serveur sur http://localhost:${PORT}`))
