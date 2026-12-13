// Générateurs basés sur des modèles : fonctionnent hors ligne, sans clé d'API.

const pick = <T,>(arr: T[], n: number): T[] =>
  [...arr].sort(() => Math.random() - 0.5).slice(0, n)

const HOOKS = [
  'Personne ne parle de ça à propos de {sujet}…',
  "J'ai testé {sujet} pendant 7 jours, voici le résultat",
  "3 erreurs que tout le monde fait avec {sujet}",
  'Si tu débutes en {niche}, regarde ça avant de continuer',
  "Le secret de {sujet} que j'aurais aimé connaître plus tôt",
  'POV : tu découvres enfin comment réussir {sujet}',
  'Arrête de scroller si tu veux progresser en {niche}',
  '{sujet} en 30 secondes, version simple',
  "Ce que les pros de {niche} ne te disent pas",
  "Avant / après : {sujet}",
]

const FORMATS = [
  'Tutoriel pas à pas (3 étapes max, texte à l’écran)',
  'Avant / après avec transition sur le beat',
  'Réponse vidéo à un commentaire de ta communauté',
  'Mythe vs réalité',
  'Coulisses / journée type',
  'Classement (top 3 ou top 5)',
  'Série en plusieurs parties (« Partie 1 »)',
  'Réaction / duo à une tendance de ta niche',
]

const CTAS = [
  'Abonne-toi pour la partie 2 👀',
  'Dis-moi en commentaire ce que tu en penses 👇',
  'Enregistre la vidéo pour plus tard 📌',
  'Partage à quelqu’un qui a besoin de voir ça',
  'Tu veux que je teste quoi ensuite ? Commente !',
]

const BROAD_TAGS = ['#fyp', '#pourtoi', '#tiktokfrance', '#astuce', '#apprendresurtiktok']

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '')

const fill = (t: string, niche: string, sujet: string) =>
  t.replaceAll('{niche}', niche || 'ta niche').replaceAll('{sujet}', sujet || niche || 'ce sujet')

export interface Idea {
  hook: string
  format: string
  caption: string
  hashtags: string[]
}

export function generateIdeas(niche: string, sujet: string, motsCles: string, count = 5): Idea[] {
  const keywords = motsCles
    .split(/[,\s]+/)
    .map(slug)
    .filter(Boolean)
  const nicheTags = [slug(niche), slug(sujet), ...keywords]
    .filter(Boolean)
    .map((t) => `#${t}`)
  const hooks = pick(HOOKS, count)
  return hooks.map((h) => {
    const hook = fill(h, niche, sujet)
    const cta = pick(CTAS, 1)[0]
    const hashtags = Array.from(
      new Set([...nicheTags.slice(0, 4), ...pick(BROAD_TAGS, 2)]),
    ).slice(0, 6)
    return {
      hook,
      format: pick(FORMATS, 1)[0],
      caption: `${hook}\n\n${cta}`,
      hashtags,
    }
  })
}

export type Tone = 'amical' | 'pro' | 'drole'

export function draftReplies(comment: string, tone: Tone): string[] {
  const c = comment.trim()
  const isQuestion = /\?|comment|pourquoi|quand|combien|où|ou |quel/i.test(c)
  const isNegative = /nul|faux|arnaque|pas d'accord|mauvais|bof|n'importe quoi/i.test(c)
  const isCompliment = /merci|top|génial|genial|incroyable|trop bien|love|bravo|❤|🔥/i.test(c)

  const base: Record<Tone, { q: string[]; n: string[]; c: string[]; d: string[] }> = {
    amical: {
      q: [
        'Super question ! Je te fais une vidéo réponse très vite 🙌',
        'Bonne question ! En bref : … (et je détaille dans une prochaine vidéo 😉)',
      ],
      n: [
        "Merci pour ton retour, je comprends ton point de vue ! Qu'est-ce que tu ferais différemment ?",
        "Pas grave si on n'est pas d'accord 🙂 Explique-moi ta méthode, ça m'intéresse !",
      ],
      c: ['Merci beaucoup, ça me motive à fond ! ❤️', 'Trop content que ça te plaise 🙏 La suite arrive bientôt !'],
      d: ['Merci pour ton commentaire ! Tu veux voir quoi dans la prochaine vidéo ?', 'Haha merci de passer par là 😄'],
    },
    pro: {
      q: [
        "Merci pour la question. Je prépare une vidéo détaillée à ce sujet, restez connectés.",
        'Excellente question : la réponse courte est … Je développe en vidéo prochainement.',
      ],
      n: [
        "Merci pour votre retour. Pourriez-vous préciser ce qui ne vous convient pas ? Je souhaite m'améliorer.",
        'Point intéressant, merci. Mon approche repose sur … mais je suis ouvert à la discussion.',
      ],
      c: ['Merci pour votre message, ravi que le contenu vous soit utile.', 'Merci ! D’autres contenus sur ce thème arrivent.'],
      d: ['Merci pour votre commentaire. Quel sujet aimeriez-vous voir ensuite ?', 'Merci de suivre le compte !'],
    },
    drole: {
      q: ['Question validée ✅ réponse en vidéo, prépare le popcorn 🍿', 'Tu poses LA question… je te réponds en vidéo 😏'],
      n: ['Aïe, touché 😅 Mais dis-moi, tu ferais comment toi ?', 'Critique notée dans mon carnet secret 📓 Tu proposes quoi ?'],
      c: ['Arrête tu vas me faire rougir 😳❤️', 'Je l’encadre ce commentaire 🖼️'],
      d: ['Commentaire approuvé par le comité 🧐', 'Merci d’être là, tu fais partie de la team maintenant 😎'],
    },
  }
  const set = base[tone]
  const pool = isNegative ? set.n : isQuestion ? set.q : isCompliment ? set.c : set.d
  return [...pool, ...set.d.slice(0, 1)]
}
