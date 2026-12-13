// Serveur local : connexion TikTok (stats) + IA Claude (idées, réponses aux commentaires).
// La clé reste côté serveur. Lancer : `ant auth login` (ou export ANTHROPIC_API_KEY=...) puis `npm run server`.
import http from 'node:http'
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import { handleTikTok } from './tiktok.ts'

try {
  process.loadEnvFile('.env')
} catch {
  // pas de fichier .env : on utilise les variables d'environnement
}

const client = new Anthropic() // lit ANTHROPIC_API_KEY ou le profil `ant auth login`
const MODEL = 'claude-opus-5-5'
const PORT = Number(process.env.PORT ?? 8787)

const SYSTEM = `Tu es un stratège de contenu TikTok francophone. Tu aides un créateur à gagner une audience réelle et engagée.
Règles : pas de faux engagement, pas de promesses de chiffres, pas de spam de hashtags.
Écris en français naturel, avec le ton de TikTok (direct, oral, emojis avec modération).`

const IdeasSchema = z.object({
  ideas: z.array(
    z.object({
      hook: z.string().describe("Accroche des 2 premières secondes, texte à l'écran ou à l'oral"),
      format: z.string().describe('Format de vidéo et déroulé en 3 temps maximum'),
      caption: z.string().describe("Légende courte avec un appel à l'action"),
      hashtags: z.array(z.string()).describe('4 à 6 hashtags, mélange niche et large, avec #'),
    }),
  ),
})

const RepliesSchema = z.object({
  replies: z.array(z.string()).describe('3 réponses différentes, prêtes à publier'),
})

async function ask<T>(prompt: string, schema: z.ZodType<T>): Promise<T> {
  const res = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(schema) },
    system: SYSTEM,
    messages: [{ role: 'user', content: prompt }],
  })
  if (res.stop_reason === 'refusal') throw new Error('Demande refusée par le modèle.')
  if (!res.parsed_output) throw new Error('Réponse illisible, réessaie.')
  return res.parsed_output as T
}

const routes: Record<string, (body: Record<string, string>) => Promise<unknown>> = {
  '/api/ideas': ({ niche = '', sujet = '', motsCles = '' }) =>
    ask(
      `Niche : ${niche}\nSujet : ${sujet}\nMots-clés : ${motsCles}\n\nPropose 5 idées de vidéos TikTok originales et précises pour ce sujet (pas génériques). Chaque idée doit être faisable avec un téléphone.`,
      IdeasSchema,
    ),
  '/api/replies': ({ comment = '', tone = 'amical', context = '' }) =>
    ask(
      `Commentaire reçu sous ma vidéo : « ${comment} »\n${context ? `Contexte de la vidéo : ${context}\n` : ''}Ton voulu : ${tone}.\n\nPropose 3 réponses courtes et authentiques qui donnent envie de continuer la conversation. Si c'est une critique, reste calme et ouvert.`,
      RepliesSchema,
    ),
}

http
  .createServer(async (req, res) => {
    if (await handleTikTok(req, res)) return
    const route = req.url ? routes[req.url] : undefined
    if (req.method !== 'POST' || !route) {
      res.writeHead(404).end()
      return
    }
    let raw = ''
    for await (const chunk of req) raw += chunk
    try {
      const body = JSON.parse(raw || '{}')
      const data = await route(body)
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(data))
    } catch (err) {
      console.error(err)
      const message = err instanceof Anthropic.APIError ? `Erreur API (${err.status})` : (err as Error).message
      res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: message }))
    }
  })
  .listen(PORT, () => console.log(`Serveur sur http://localhost:${PORT}`))
