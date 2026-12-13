// IA Claude pour les idées de vidéos et les réponses aux commentaires.
// Identifiants : ANTHROPIC_API_KEY (ou un profil `ant auth login` en local).
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'

const MODEL = 'claude-opus-5-5'
let client: Anthropic | null = null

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
  client ??= new Anthropic()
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

const clip = (v: unknown, n = 500) => String(v ?? '').slice(0, n)

const routes: Record<string, (b: Record<string, unknown>) => Promise<unknown>> = {
  '/api/ideas': (b) =>
    ask(
      `Niche : ${clip(b.niche)}\nSujet : ${clip(b.sujet)}\nMots-clés : ${clip(b.motsCles)}\n\nPropose 5 idées de vidéos TikTok originales et précises pour ce sujet (pas génériques). Chaque idée doit être faisable avec un téléphone.`,
      IdeasSchema,
    ),
  '/api/replies': (b) =>
    ask(
      `Commentaire reçu sous ma vidéo : « ${clip(b.comment, 1000)} »\nTon voulu : ${clip(b.tone, 20)}.\n\nPropose 3 réponses courtes et authentiques qui donnent envie de continuer la conversation. Si c'est une critique, reste calme et ouvert.`,
      RepliesSchema,
    ),
}

export async function handleAI(req: Request): Promise<Response | null> {
  const route = routes[new URL(req.url).pathname]
  if (!route || req.method !== 'POST') return null
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    return Response.json(await route(body))
  } catch (err) {
    console.error(err)
    const message = err instanceof Anthropic.APIError ? `Erreur API (${err.status})` : (err as Error).message
    return Response.json({ error: message }, { status: 500 })
  }
}
