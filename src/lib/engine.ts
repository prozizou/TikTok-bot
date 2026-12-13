// Moteur d'automatisation conforme : il ne fait QUE des tâches autorisées
// (synchroniser les stats via l'API officielle, rappels, rapports). Il tourne tant que l'app est ouverte.
import { useEffect } from 'react'
import { dateKey, getStore, setStore, uid, useStore } from './storage'
import { log } from './log'
import { engagement, fetchServerStatus, mergeServerAccounts, syncAccount, type Account, type ActionLog, type Post, type Snapshot } from './data'

export type RuleType = 'sync-stats' | 'post-reminders' | 'daily-session' | 'weekly-report'
export type EngineState = 'running' | 'paused' | 'stopped'

export interface Rule {
  id: RuleType
  enabled: boolean
  intervalMin: number
  hour?: number // pour la session quotidienne
  lastRun?: number
  nextRun?: number
  failures: number
}

export interface Run {
  id: string
  rule: RuleType
  start: number
  end: number
  status: 'ok' | 'erreur'
  message: string
}

export interface Report {
  id: string
  createdAt: number
  period: string
  lines: string[]
}

export const RULE_INFO: Record<RuleType, { label: string; description: string }> = {
  'sync-stats': {
    label: 'Synchroniser les stats',
    description: 'Importe abonnés, vues et vidéos de chaque compte connecté via l’API officielle TikTok.',
  },
  'post-reminders': {
    label: 'Rappels de publication',
    description: 'Prévient 15 minutes avant chaque vidéo programmée et signale les publications en retard.',
  },
  'daily-session': {
    label: 'Rappel de session d’engagement',
    description: 'Rappelle de faire ta session quotidienne (à la main) si elle n’est pas encore faite.',
  },
  'weekly-report': {
    label: 'Rapport hebdomadaire',
    description: 'Génère chaque semaine un résumé de la progression de chaque compte.',
  },
}

export const DEFAULT_RULES: Rule[] = [
  { id: 'sync-stats', enabled: true, intervalMin: 360, failures: 0 },
  { id: 'post-reminders', enabled: true, intervalMin: 5, failures: 0 },
  { id: 'daily-session', enabled: true, intervalMin: 60, hour: 18, failures: 0 },
  { id: 'weekly-report', enabled: true, intervalMin: 7 * 24 * 60, failures: 0 },
]

export const useRules = () => useStore<Rule[]>('engine-rules', DEFAULT_RULES)
export const useEngineState = () => useStore<EngineState>('engine-state', 'running')
export const useRuns = () => useStore<Run[]>('engine-runs', [])
export const useReports = () => useStore<Report[]>('reports', [])

const TICK_MS = 15_000
const MAX_BACKOFF_MIN = 60
let busy = false

function notify(title: string, body: string) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body })
  } catch {
    // notifications indisponibles
  }
}

// --- Tâches -------------------------------------------------------------------

async function syncAll(): Promise<string> {
  const status = await fetchServerStatus()
  if (!status.reachable) throw new Error('Serveur injoignable')
  mergeServerAccounts(status)
  const accounts = getStore<Account[]>('accounts', []).filter((a) => a.source === 'tiktok' && a.status !== 'expire')
  if (!accounts.length) return 'Aucun compte TikTok connecté'
  let ok = 0
  const errors: string[] = []
  for (const a of accounts) {
    try {
      await syncAccount(a.id)
      ok++
    } catch (err) {
      errors.push(`${a.name} : ${(err as Error).message}`)
    }
    await new Promise((r) => setTimeout(r, 1500)) // espace les appels (limites de l'API)
  }
  if (errors.length && !ok) throw new Error(errors.join(' · '))
  if (errors.length) log.alerte('Synchronisation', errors.join(' · '))
  return `${ok} compte(s) synchronisé(s)`
}

function postReminders(): string {
  const now = Date.now()
  let reminded = 0
  let late = 0
  setStore<Post[]>(
    'posts-v2',
    (posts) =>
      posts.map((p) => {
        if (p.status !== 'programme' || !p.scheduledAt) return p
        const at = new Date(p.scheduledAt).getTime()
        if (!p.reminded && at - now <= 15 * 60_000 && at > now - 60 * 60_000) {
          reminded++
          notify('Publication bientôt', `« ${p.title} » est prévue à ${p.scheduledAt.slice(11)}`)
          log.info('Publication', `Rappel : « ${p.title} » à ${p.scheduledAt.slice(11)}`)
          return { ...p, reminded: true }
        }
        if (at < now - 60 * 60_000 && !p.reminded) late++
        return p
      }),
    [],
  )
  if (late) log.alerte('Publication', `${late} publication(s) programmée(s) en retard`)
  return reminded ? `${reminded} rappel(s) envoyé(s)` : 'Rien à rappeler'
}

function dailySession(rule: Rule): string {
  const hour = rule.hour ?? 18
  if (new Date().getHours() < hour) return `Rappel prévu à ${hour} h`
  const today = dateKey()
  const lastKey = getStore<string>('session-reminded', '')
  if (lastKey === today) return 'Déjà rappelé aujourd’hui'
  const actions = getStore<ActionLog[]>('engagement-actions', []).filter((a) => dateKey(new Date(a.ts)) === today)
  setStore('session-reminded', today, '')
  if (actions.length) return `Session déjà faite (${actions.length} action(s))`
  notify('Session d’engagement', 'Prends 15 minutes pour échanger avec ta niche.')
  log.info('Audience', 'Rappel : session d’engagement du jour pas encore faite')
  return 'Rappel envoyé'
}

function weeklyReport(): string {
  const snaps = getStore<Snapshot[]>('snapshots', [])
  const accounts = getStore<Account[]>('accounts', [])
  const since = dateKey(new Date(Date.now() - 7 * 86_400_000))
  const lines: string[] = []
  for (const a of accounts) {
    const own = snaps.filter((s) => s.accountId === a.id).sort((x, y) => x.date.localeCompare(y.date))
    const last = own.at(-1)
    if (!last) continue
    const base = own.find((s) => s.date >= since) ?? own[0]
    const d = last.followers - base.followers
    lines.push(
      `${a.name} : ${last.followers.toLocaleString('fr-FR')} abonnés (${d >= 0 ? '+' : ''}${d.toLocaleString('fr-FR')} en 7 jours), engagement ${engagement(last).toFixed(1)} %`,
    )
  }
  const posts = getStore<Post[]>('posts-v2', []).filter((p) => p.status === 'publie' && p.scheduledAt.slice(0, 10) >= since)
  lines.push(`${posts.length} vidéo(s) publiée(s) cette semaine`)
  const report: Report = { id: uid(), createdAt: Date.now(), period: `${since} → ${dateKey()}`, lines }
  setStore<Report[]>('reports', (prev) => [report, ...prev].slice(0, 52), [])
  log.succes('Rapports', 'Rapport hebdomadaire généré')
  return 'Rapport généré'
}

async function execute(rule: Rule): Promise<string> {
  switch (rule.id) {
    case 'sync-stats':
      return syncAll()
    case 'post-reminders':
      return postReminders()
    case 'daily-session':
      return dailySession(rule)
    case 'weekly-report':
      return weeklyReport()
  }
}

/** Exécute une règle maintenant et enregistre le résultat (historique, journal, reprise après erreur). */
export async function runRule(id: RuleType, manual = false) {
  const rule = getStore<Rule[]>('engine-rules', DEFAULT_RULES).find((r) => r.id === id)
  if (!rule) return
  const start = Date.now()
  let status: Run['status'] = 'ok'
  let message: string
  try {
    message = await execute(rule)
  } catch (err) {
    status = 'erreur'
    message = (err as Error).message
  }
  const end = Date.now()
  setStore<Run[]>('engine-runs', (prev) => [{ id: uid(), rule: id, start, end, status, message }, ...prev].slice(0, 300), [])
  setStore<Rule[]>(
    'engine-rules',
    (prev) =>
      prev.map((r) => {
        if (r.id !== id) return r
        if (status === 'ok') return { ...r, lastRun: end, failures: 0, nextRun: end + r.intervalMin * 60_000 }
        // Reprise automatique : nouvel essai avec un délai qui double à chaque échec (max 60 min).
        const failures = r.failures + 1
        const delay = Math.min(2 ** (failures - 1), MAX_BACKOFF_MIN)
        return { ...r, lastRun: end, failures, nextRun: end + delay * 60_000 }
      }),
    DEFAULT_RULES,
  )
  if (status === 'erreur') log.erreur('Automatisation', `${RULE_INFO[id].label} : ${message}`)
  else if (manual || id === 'sync-stats') log.info('Automatisation', `${RULE_INFO[id].label} : ${message}`)
}

async function tick() {
  if (busy || getStore<EngineState>('engine-state', 'running') !== 'running') return
  busy = true
  try {
    const now = Date.now()
    for (const rule of getStore<Rule[]>('engine-rules', DEFAULT_RULES)) {
      if (!rule.enabled) continue
      if (rule.nextRun && rule.nextRun > now) continue
      if (getStore<EngineState>('engine-state', 'running') !== 'running') break
      await runRule(rule.id)
    }
  } finally {
    busy = false
  }
}

export function setEngineState(state: EngineState) {
  setStore<EngineState>('engine-state', state, 'running')
  if (state === 'stopped') {
    // Arrêt : on oublie la planification, tout repartira de zéro au redémarrage.
    setStore<Rule[]>('engine-rules', (prev) => prev.map((r) => ({ ...r, nextRun: undefined, failures: 0 })), DEFAULT_RULES)
  }
  log.info('Automatisation', { running: 'Moteur démarré', paused: 'Moteur en pause', stopped: 'Moteur arrêté' }[state])
}

/** Fait tourner le moteur en arrière-plan tant que l'app est ouverte. */
export function useEngine() {
  useEffect(() => {
    const first = setTimeout(tick, 3000)
    const timer = setInterval(tick, TICK_MS)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [])
}
