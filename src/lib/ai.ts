// Appelle le serveur IA local. Renvoie null s'il n'est pas lancé, pour retomber sur les modèles hors ligne.
export async function callAI<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}
