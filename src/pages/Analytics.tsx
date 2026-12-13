import { useState } from 'react'
import { Download, Copy } from 'lucide-react'
import LineChart from '../components/LineChart'
import { Card, Kpi, PageHeader } from '../components/ui'
import { SERIES_COLORS } from '../lib/colors'
import { engagement, ensureManualAccount, useAccounts, useSnapshots, useVideos, type Snapshot } from '../lib/data'
import { dateKey, fmt, fmtDate, useNow, useStore } from '../lib/storage'
import { useReports } from '../lib/engine'

type Metric = 'followers' | 'views' | 'likes' | 'comments' | 'shares' | 'engagement'
const METRICS: Record<Metric, string> = {
  followers: 'Abonnés',
  views: 'Vues',
  likes: 'J’aime',
  comments: 'Commentaires',
  shares: 'Partages',
  engagement: 'Engagement (%)',
}
const RANGES: [number, string][] = [[7, '7 jours'], [30, '30 jours'], [90, '90 jours'], [0, 'Tout']]

const value = (s: Snapshot, m: Metric) => (m === 'engagement' ? engagement(s) : s[m])

export default function Analytics() {
  const [accounts] = useAccounts()
  const [snapshots, setSnapshots] = useSnapshots()
  const [reports] = useReports()
  const [selected, setSelected] = useStore<string[]>('analytics-accounts', [])
  const [metric, setMetric] = useStore<Metric>('analytics-metric', 'followers')
  const [range, setRange] = useStore('analytics-range', 30)
  const [copied, setCopied] = useState(false)
  const now = useNow()

  const active = accounts.filter((a) => (selected.length ? selected.includes(a.id) : true))
  const since = range ? dateKey(new Date(now - range * 86_400_000)) : ''
  const byAccount = (id: string) => snapshots.filter((s) => s.accountId === id && s.date >= since).sort((a, b) => a.date.localeCompare(b.date))

  const series = active.map((a) => ({
    id: a.id,
    name: a.name,
    color: SERIES_COLORS[accounts.indexOf(a) % SERIES_COLORS.length],
    points: byAccount(a.id).map((s) => ({ date: s.date, value: value(s, metric) })),
  }))

  const rows = active.map((a) => {
    const list = byAccount(a.id)
    const first = list[0]
    const last = list.at(-1)
    return { a, first, last, delta: first && last ? last.followers - first.followers : 0 }
  })

  const totals = rows.reduce(
    (t, r) => (r.last ? { followers: t.followers + r.last.followers, delta: t.delta + r.delta, views: t.views + r.last.views, likes: t.likes + r.last.likes, comments: t.comments + r.last.comments, shares: t.shares + r.last.shares } : t),
    { followers: 0, delta: 0, views: 0, likes: 0, comments: 0, shares: 0 },
  )

  const reportText = (() => {
    const lines = [`Rapport TikTok du ${fmtDate(dateKey())} (${RANGES.find(([d]) => d === range)?.[1]})`, '']
    for (const r of rows) {
      if (!r.last) continue
      lines.push(`${r.a.name} : ${fmt(r.last.followers)} abonnés (${r.delta >= 0 ? '+' : ''}${fmt(r.delta)}), ${fmt(r.last.views)} vues récentes, engagement ${engagement(r.last).toFixed(1)} %`)
    }
    return lines.join('\n')
  })()

  const exportCsv = () => {
    const head = 'compte,date,abonnes,vues,jaime,commentaires,partages,engagement'
    const lines = snapshots
      .filter((s) => active.some((a) => a.id === s.accountId) && s.date >= since)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((s) => [JSON.stringify(accounts.find((a) => a.id === s.accountId)?.name ?? s.accountId), s.date, s.followers, s.views, s.likes, s.comments, s.shares, engagement(s).toFixed(2)].join(','))
    const blob = new Blob([[head, ...lines].join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `stats-tiktok-${dateKey()}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      <PageHeader
        title="Statistiques"
        intro="Abonnés, vues et engagement de tes comptes dans le temps. Les vues, j’aime, commentaires et partages portent sur les 60 vidéos les plus récentes de chaque compte."
        actions={
          <>
            <button className="secondary" onClick={async () => { await navigator.clipboard.writeText(reportText).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
              <Copy size={16} /> {copied ? 'Copié' : 'Copier le rapport'}
            </button>
            <button className="secondary" onClick={exportCsv}><Download size={16} /> Exporter CSV</button>
          </>
        }
      />

      <div className="filters">
        {accounts.map((a, i) => {
          const on = !selected.length || selected.includes(a.id)
          return (
            <button key={a.id} className={on ? 'chip active' : 'chip'} onClick={() => setSelected(on ? (selected.length ? selected.filter((x) => x !== a.id) : accounts.filter((x) => x.id !== a.id).map((x) => x.id)) : [...selected, a.id])}>
              <i className="swatch" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} /> {a.name}
            </button>
          )
        })}
        <select value={metric} onChange={(e) => setMetric(e.target.value as Metric)} aria-label="Indicateur">
          {Object.entries(METRICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={range} onChange={(e) => setRange(Number(e.target.value))} aria-label="Période">
          {RANGES.map(([d, l]) => <option key={d} value={d}>{l}</option>)}
        </select>
      </div>

      {!accounts.length && <p className="notice">Connecte un compte dans <a href="#comptes">Comptes</a> ou ajoute un profil manuel pour commencer.</p>}

      <div className="kpis">
        <Kpi label="Abonnés" value={fmt(totals.followers)} delta={totals.delta} hint="sur la période" />
        <Kpi label="Vues récentes" value={fmt(totals.views)} />
        <Kpi label="J’aime" value={fmt(totals.likes)} />
        <Kpi label="Commentaires" value={fmt(totals.comments)} />
        <Kpi label="Engagement" value={`${engagement(totals).toFixed(1)} %`} hint="bon au-dessus de 5 %" />
      </div>

      <Card title={`${METRICS[metric]} · ${RANGES.find(([d]) => d === range)?.[1]}`}>
        <LineChart series={series.filter((s) => s.points.length)} unit={metric === 'engagement' ? ' %' : ''} />
      </Card>

      {rows.length > 1 && (
        <Card title="Comparaison des comptes">
          <div className="scroll">
            <table>
              <thead><tr><th>Compte</th><th>Abonnés</th><th>Évolution</th><th>Vues</th><th>Engagement</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.a.id}>
                    <td>{r.a.name}</td>
                    <td>{fmt(r.last?.followers)}</td>
                    <td className={r.delta >= 0 ? 'up' : 'down'}>{r.delta >= 0 ? '+' : ''}{fmt(r.delta)}</td>
                    <td>{fmt(r.last?.views)}</td>
                    <td>{engagement(r.last).toFixed(1)} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {active.filter((a) => a.source === 'tiktok').slice(0, 3).map((a) => <TopVideos key={a.id} accountId={a.id} name={a.name} />)}

      <ManualEntry
        onSave={(s) => setSnapshots((prev) => [...prev.filter((x) => !(x.accountId === s.accountId && x.date === s.date)), s])}
      />

      {reports.length > 0 && (
        <Card title="Rapports hebdomadaires">
          {reports.slice(0, 6).map((r) => (
            <details key={r.id}>
              <summary>{r.period.split(' → ').map(fmtDate).join(' → ')}</summary>
              <ul>{r.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
            </details>
          ))}
        </Card>
      )}
    </>
  )
}

function TopVideos({ accountId, name }: { accountId: string; name: string }) {
  const [videos] = useVideos(accountId)
  const top = [...videos].sort((a, b) => b.view_count - a.view_count).slice(0, 8)
  if (!top.length) return null
  const rate = (v: (typeof top)[number]) => (v.view_count ? ((v.like_count + v.comment_count + v.share_count) / v.view_count) * 100 : 0)
  return (
    <Card title={`Meilleures vidéos récentes · ${name}`}>
      <div className="scroll">
        <table>
          <thead><tr><th>Vidéo</th><th>Vues</th><th>J’aime</th><th>Comm.</th><th>Partages</th><th>Engag.</th></tr></thead>
          <tbody>
            {top.map((v) => (
              <tr key={v.id}>
                <td className="video">
                  <a href={v.share_url} target="_blank" rel="noreferrer">{v.title || v.video_description || 'Sans titre'}</a>
                  <div className="muted small">{new Date(v.create_time * 1000).toLocaleDateString('fr-FR')}</div>
                </td>
                <td>{fmt(v.view_count)}</td><td>{fmt(v.like_count)}</td><td>{fmt(v.comment_count)}</td><td>{fmt(v.share_count)}</td>
                <td>{rate(v).toFixed(1)} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Regarde les points communs de tes 3 meilleures vidéos (accroche, format, durée, heure) et refais-en des variantes.</p>
    </Card>
  )
}

function ManualEntry({ onSave }: { onSave: (s: Snapshot) => void }) {
  const [accounts] = useAccounts()
  const [form, setForm] = useState<Snapshot>(() => ({ accountId: '', date: dateKey(), followers: 0, views: 0, likes: 0, comments: 0, shares: 0 }))
  const accountId = form.accountId || accounts[0]?.id || ''
  const num = (k: 'followers' | 'views' | 'likes' | 'comments' | 'shares', label: string) => (
    <label key={k}>
      {label}
      <input type="number" min={0} value={form[k]} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} />
    </label>
  )
  return (
    <Card title="Saisie manuelle">
      <p className="muted small">Pour un profil manuel, ou pour compléter un jour manquant. Les chiffres viennent de TikTok Studio → Analyse.</p>
      <div className="form-grid four">
        <label>
          Compte
          <select value={accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label>
          Date
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </label>
        {num('followers', 'Abonnés')}
        {num('views', 'Vues')}
        {num('likes', 'J’aime')}
        {num('comments', 'Commentaires')}
        {num('shares', 'Partages')}
        <button
          onClick={() => {
            if (!accountId) ensureManualAccount()
            onSave({ ...form, accountId: accountId || 'manuel' })
          }}
        >
          Enregistrer
        </button>
      </div>
    </Card>
  )
}
