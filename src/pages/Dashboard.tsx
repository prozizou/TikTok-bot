import LineChart from '../components/LineChart'
import { Card, Kpi, PageHeader } from '../components/ui'
import { SERIES_COLORS } from '../lib/colors'
import { engagement, POST_STATUS, useAccounts, useActions, usePosts, useSnapshots, useLimits } from '../lib/data'
import { RULE_INFO, useEngineState, useRules } from '../lib/engine'
import { useLog } from '../lib/log'
import { dateKey, fmt, fmtTime, useNow } from '../lib/storage'

export default function Dashboard() {
  const [accounts] = useAccounts()
  const [snapshots] = useSnapshots()
  const [posts] = usePosts()
  const [actions] = useActions()
  const [limits] = useLimits()
  const [state] = useEngineState()
  const [rules] = useRules()
  const entries = useLog()
  const now = useNow()

  const since = dateKey(new Date(now - 30 * 86_400_000))
  const week = dateKey(new Date(now - 7 * 86_400_000))
  const latest = accounts.map((a) => snapshots.filter((s) => s.accountId === a.id).sort((x, y) => x.date.localeCompare(y.date)))
  const sum = (pick: (list: typeof snapshots) => number) => latest.reduce((t, l) => t + pick(l), 0)
  const followers = sum((l) => l.at(-1)?.followers ?? 0)
  const weekDelta = sum((l) => {
    const last = l.at(-1)
    const base = l.find((s) => s.date >= week) ?? l[0]
    return last && base ? last.followers - base.followers : 0
  })
  const totals = latest.reduce(
    (t, l) => {
      const s = l.at(-1)
      return s ? { views: t.views + s.views, likes: t.likes + s.likes, comments: t.comments + s.comments, shares: t.shares + s.shares } : t
    },
    { views: 0, likes: 0, comments: 0, shares: 0 },
  )
  const upcoming = posts
    .filter((p) => p.status === 'programme' && p.scheduledAt && new Date(p.scheduledAt).getTime() > now - 3600_000)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
    .slice(0, 5)
  const todayActions = actions.filter((a) => dateKey(new Date(a.ts)) === dateKey(new Date(now))).length
  const nextRule = rules.filter((r) => r.enabled && r.nextRun).sort((a, b) => a.nextRun! - b.nextRun!)[0]

  return (
    <>
      <PageHeader
        title={weekDelta > 0 ? `+${fmt(weekDelta)} abonnés cette semaine` : 'Tableau de bord'}
        intro={accounts.length ? `${accounts.length} compte(s) suivi(s). Tes chiffres se mettent à jour automatiquement quand le moteur tourne.` : 'Commence par connecter ton compte TikTok dans Comptes.'}
      />
      <div className="kpis">
        <Kpi label="Abonnés" value={fmt(followers)} delta={weekDelta} hint="sur 7 jours" />
        <Kpi label="Vues récentes" value={fmt(totals.views)} />
        <Kpi label="Engagement" value={`${engagement(totals).toFixed(1)} %`} />
        <Kpi label="Programmées" value={posts.filter((p) => p.status === 'programme').length} />
        <Kpi label="Actions du jour" value={`${todayActions} / ${limits.likes + limits.comments + limits.follows}`} />
      </div>

      <div className="dash-grid">
        <Card title="Abonnés, 30 derniers jours" className="span-2">
          <LineChart
            series={accounts
              .map((a, i) => ({
                id: a.id,
                name: a.name,
                color: SERIES_COLORS[i % SERIES_COLORS.length],
                points: snapshots.filter((s) => s.accountId === a.id && s.date >= since).map((s) => ({ date: s.date, value: s.followers })),
              }))
              .filter((s) => s.points.length)}
          />
        </Card>

        <Card title="Prochaines publications" actions={<a href="#contenu">Tout voir</a>}>
          <ul className="list compact">
            {upcoming.map((p) => (
              <li key={p.id}>
                <span className="when">{p.scheduledAt.slice(8, 10)}/{p.scheduledAt.slice(5, 7)} · {p.scheduledAt.slice(11)}</span>
                <span className="grow">{p.title || 'Sans titre'}</span>
                <span className={`badge ${p.status}`}>{POST_STATUS[p.status]}</span>
              </li>
            ))}
          </ul>
          {!upcoming.length && <p className="empty">Rien de programmé. La régularité est ton meilleur levier : vise 3 à 5 vidéos par semaine.</p>}
        </Card>

        <Card title="Automatisation" actions={<a href="#automatisation">Gérer</a>}>
          <p>
            <span className={`badge engine-${state}`}>{{ running: 'En marche', paused: 'En pause', stopped: 'Arrêté' }[state]}</span>
          </p>
          {nextRule && state === 'running' && (
            <p className="muted small">Prochaine tâche : {RULE_INFO[nextRule.id].label.toLowerCase()} à {fmtTime(nextRule.nextRun!)}</p>
          )}
          <ul className="list compact">
            {accounts.map((a) => (
              <li key={a.id}>
                <span className="grow">{a.name}</span>
                <span className={`badge ${a.status}`}>{{ ok: 'Actif', erreur: 'Erreur', expire: 'À reconnecter', manuel: 'Manuel' }[a.status]}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Activité en direct" actions={<a href="#journal">Journal</a>} className="span-2">
          <ul className="log">
            {entries.slice(0, 8).map((e) => (
              <li key={e.id} className={e.level}>
                <time>{fmtTime(e.ts)}</time>
                <span className="source">{e.source}</span>
                <span className="grow">{e.message}</span>
              </li>
            ))}
          </ul>
          {!entries.length && <p className="empty">Aucune activité pour l’instant.</p>}
        </Card>
      </div>
    </>
  )
}
