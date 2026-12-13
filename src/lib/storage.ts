import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

// Petit magasin persistant (localStorage) partagé entre toutes les pages :
// quand une page écrit une clé, toutes celles qui la lisent se mettent à jour.

const cache = new Map<string, unknown>()
const listeners = new Map<string, Set<() => void>>()

export function getStore<T>(key: string, initial: T): T {
  if (!cache.has(key)) {
    try {
      const raw = localStorage.getItem(key)
      cache.set(key, raw ? JSON.parse(raw) : initial)
    } catch {
      cache.set(key, initial)
    }
  }
  return cache.get(key) as T
}

export type Updater<T> = T | ((prev: T) => T)

export function setStore<T>(key: string, value: Updater<T>, initial?: T) {
  const prev = getStore(key, initial as T)
  const next = typeof value === 'function' ? (value as (p: T) => T)(prev) : value
  cache.set(key, next)
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    // stockage plein ou indisponible : on garde la valeur en mémoire
  }
  listeners.get(key)?.forEach((l) => l())
}

export function useStore<T>(key: string, initial: T) {
  const subscribe = useCallback(
    (cb: () => void) => {
      if (!listeners.has(key)) listeners.set(key, new Set())
      listeners.get(key)!.add(cb)
      return () => listeners.get(key)!.delete(cb)
    },
    [key],
  )
  const value = useSyncExternalStore(subscribe, () => getStore(key, initial))
  const set = useCallback((v: Updater<T>) => setStore(key, v, initial), [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return [value, set] as const
}

/** Ancien nom, gardé pour les composants existants. */
export const useLocalState = useStore

export const uid = () => Math.random().toString(36).slice(2, 10)

const pad = (n: number) => String(n).padStart(2, '0')

/** Date locale au format AAAA-MM-JJ. */
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayLocal = () => dateKey()

/** Date et heure locales au format AAAA-MM-JJTHH:mm (valeur d'un input datetime-local). */
export const localDateTime = (d = new Date()) => `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`

export const fmt = (n: number | undefined) => (n ?? 0).toLocaleString('fr-FR')
export const fmtDate = (key: string) => key.split('-').reverse().join('/')
export const fmtTime = (ts: number) =>
  new Date(ts).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Heure courante, rafraîchie chaque minute (pour les vues « en direct »). */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}
