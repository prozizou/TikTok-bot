import { Pause, Play, Square, Zap } from 'lucide-react'
import { Card, PageHeader } from '../components/ui'
import { RULE_INFO, runRule, setEngineState, useEngineState, useRules, useRuns, type Rule } from '../lib/engine'
import { fmtTime } from '../lib/storage'
import { useState } from 'react'

const STATE_LABEL = { running: 'En marche', paused: 'En pause', stopped: 'Arrêté' }

const every = (min: number) => (min >= 1440 ? `${Math.round(min / 1440)} j` : min >= 60 ? `${Math.round(min / 60)} h` : `${min} min`)

export default function Automation() {
  const [state] = useEngineState()
  const [rules, setRules] = useRules()
  const [runs] = useRuns()
  const [running, setRunning] = useState<string | null>(null)
  const patch = (id: Rule['id'], p: Partial<Rule>) => setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...p } : r)))

  return (
    <>
      <PageHeader
        title="Automatisation"
        intro="Le moteur exécute en arrière-plan, tant que l’app est ouverte, des tâches autorisées : synchroniser tes stats via l’API officielle, te rappeler tes publications et ta session, et générer tes rapports. Il n’agit jamais sur TikTok à ta place."
        actions={
          <div className="row">
            <span className={`badge engine-${state}`}>{STATE_LABEL[state]}</span>
            {state !== 'running' && <button onClick={() => setEngineState('running')}><Play size={16} /> {state === 'paused' ? 'Reprendre' : 'Démarrer'}</button>}
            {state === 'running' && <button className="secondary" onClick={() => setEngineState('paused')}><Pause size={16} /> Pause</button>}
            {state !== 'stopped' && <button className="secondary" onClick={() => setEngineState('stopped')}><Square size={16} /> Arrêter</button>}
          </div>
        }
      />

      <div className="grid-cards">
        {rules.map((r) => (
          <Card key={r.id} className="rule">
            <div className="card-head">
              <h2>{RULE_INFO[r.id].label}</h2>
              <label className="switch">
                <input type="checkbox" checked={r.enabled} onChange={(e) => patch(r.id, { enabled: e.target.checked })} />
                <span aria-hidden />
                <span className="sr-only">Activer</span>
              </label>
            </div>
            <p className="muted small">{RULE_INFO[r.id].description}</p>
            <div className="form-grid">
              {r.id === 'sync-stats' && (
                <label>
                  Fréquence
                  <select value={r.intervalMin} onChange={(e) => patch(r.id, { intervalMin: Number(e.target.value), nextRun: undefined })}>
                    {[60, 180, 360, 720, 1440].map((m) => <option key={m} value={m}>Toutes les {every(m)}</option>)}
                  </select>
                </label>
              )}
              {r.id === 'daily-session' && (
                <label>
                  Heure du rappel
                  <select value={r.hour ?? 18} onChange={(e) => patch(r.id, { hour: Number(e.target.value) })}>
                    {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}
                  </select>
                </label>
              )}
            </div>
            <p className="muted small">
              {r.lastRun ? `Dernière exécution : ${fmtTime(r.lastRun)}` : 'Jamais exécutée'}
              {r.nextRun && r.enabled && state === 'running' ? ` · prochaine : ${fmtTime(r.nextRun)}` : ''}
              {r.failures > 0 && <span className="down"> · {r.failures} échec(s), nouvel essai automatique</span>}
            </p>
            <button
              className="secondary"
              disabled={running === r.id}
              onClick={async () => {
                setRunning(r.id)
                await runRule(r.id, true)
                setRunning(null)
              }}
            >
              <Zap size={15} /> Exécuter maintenant
            </button>
          </Card>
        ))}
      </div>

      <Card title="Historique des exécutions">
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Date</th><th>Tâche</th><th>Résultat</th><th>Durée</th></tr></thead>
            <tbody>
              {runs.slice(0, 50).map((r) => (
                <tr key={r.id}>
                  <td>{fmtTime(r.start)}</td>
                  <td>{RULE_INFO[r.rule].label}</td>
                  <td><span className={`badge ${r.status === 'ok' ? 'ok' : 'erreur'}`}>{r.status === 'ok' ? 'OK' : 'Erreur'}</span> {r.message}</td>
                  <td>{((r.end - r.start) / 1000).toFixed(1)} s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!runs.length && <p className="empty">Aucune exécution pour l’instant.</p>}
      </Card>
    </>
  )
}
