import { setStore, uid, useStore } from './storage'

export type Level = 'info' | 'succes' | 'alerte' | 'erreur'

export interface LogEntry {
  id: string
  ts: number
  level: Level
  source: string
  message: string
}

const KEY = 'activity-log'
const MAX = 500

function push(level: Level, source: string, message: string) {
  const entry: LogEntry = { id: uid(), ts: Date.now(), level, source, message }
  setStore<LogEntry[]>(KEY, (prev) => [entry, ...prev].slice(0, MAX), [])
  if (level === 'erreur') console.error(`[${source}] ${message}`)
}

/** Journal d'activité structuré, visible dans la page Journal. */
export const log = {
  info: (source: string, message: string) => push('info', source, message),
  succes: (source: string, message: string) => push('succes', source, message),
  alerte: (source: string, message: string) => push('alerte', source, message),
  erreur: (source: string, message: string) => push('erreur', source, message),
  clear: () => setStore<LogEntry[]>(KEY, [], []),
}

export const useLog = () => useStore<LogEntry[]>(KEY, [])[0]
