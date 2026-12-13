// Point d'entrée commun : utilisé par la fonction Vercel (api/index.ts) et par le serveur local (server/dev.ts).
import { handleAI } from './ai.js'
import { handleTikTok } from './tiktok.js'

export async function handle(req: Request): Promise<Response> {
  return (await handleTikTok(req)) ?? (await handleAI(req)) ?? Response.json({ error: 'Introuvable' }, { status: 404 })
}
