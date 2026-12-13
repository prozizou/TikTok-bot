import { useEffect, useMemo, useRef, useState } from 'react'
import { fmtDate } from '../lib/storage'

export interface Series {
  id: string
  name: string
  color: string // variable CSS, ex. var(--series-1)
  points: { date: string; value: number }[]
}

const H = 240
const PAD = { top: 16, right: 16, bottom: 28, left: 56 }

const dayMs = (d: string) => new Date(d + 'T12:00').getTime()

function niceTicks(min: number, max: number, count = 4) {
  if (min === max) {
    min -= 1
    max += 1
  }
  const step0 = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0
  const start = Math.floor(min / step) * step
  const ticks: number[] = []
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Math.round(v * 1000) / 1000)
  return ticks
}

const compact = (n: number) =>
  Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : Math.abs(n) >= 1e4 ? `${Math.round(n / 1e3)} k` : n.toLocaleString('fr-FR')

/** Courbe(s) d'évolution avec axes, réticule et infobulle au survol. */
export default function LineChart({ series, unit = '' }: { series: Series[]; unit?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [hover, setHover] = useState<string | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { dates, x, y, yTicks } = useMemo(() => {
    const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort()
    const values = series.flatMap((s) => s.points.map((p) => p.value))
    const ticks = niceTicks(Math.min(...values, 0) < 0 ? Math.min(...values) : Math.min(...values) * 0.95, Math.max(...values))
    const lo = ticks[0]
    const hi = ticks.at(-1)!
    const t0 = dayMs(dates[0] ?? '2000-01-01')
    const t1 = dayMs(dates.at(-1) ?? '2000-01-01')
    const iw = Math.max(10, width - PAD.left - PAD.right)
    const ih = H - PAD.top - PAD.bottom
    return {
      dates,
      yTicks: ticks,
      x: (d: string) => PAD.left + (t1 === t0 ? iw / 2 : ((dayMs(d) - t0) / (t1 - t0)) * iw),
      y: (v: number) => PAD.top + ih - ((v - lo) / (hi - lo || 1)) * ih,
    }
  }, [series, width])

  if (!dates.length) return <div className="empty">Pas encore de données : synchronise un compte ou saisis des chiffres.</div>

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    let best = dates[0]
    for (const d of dates) if (Math.abs(x(d) - px) < Math.abs(x(best) - px)) best = d
    setHover(best)
  }

  const xLabels = dates.length <= 2 ? dates : [dates[0], dates[Math.floor(dates.length / 2)], dates.at(-1)!]
  const tipLeft = hover ? Math.min(Math.max(x(hover) - 105, 0), width - 210) : 0

  return (
    <div className="chart" ref={ref}>
      {series.length >= 2 && (
        <div className="legend">
          {series.map((s) => (
            <span key={s.id}>
              <i style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <svg width={width} height={H} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label="Graphique d'évolution">
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="axis">
              {compact(t)}
            </text>
          </g>
        ))}
        {xLabels.map((d, i) => (
          <text key={d} x={x(d)} y={H - 8} className="axis" textAnchor={i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}>
            {fmtDate(d).slice(0, 5)}
          </text>
        ))}
        {series.map((s) => {
          const pts = [...s.points].sort((a, b) => a.date.localeCompare(b.date))
          return (
            <g key={s.id} style={{ color: s.color }}>
              <polyline points={pts.map((p) => `${x(p.date)},${y(p.value)}`).join(' ')} className="line" />
              {pts.length === 1 && <circle cx={x(pts[0].date)} cy={y(pts[0].value)} r={5} className="dot" />}
            </g>
          )
        })}
        {hover && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} className="crosshair" />
            {series.map((s) => {
              const p = s.points.find((q) => q.date === hover)
              return p ? <circle key={s.id} cx={x(hover)} cy={y(p.value)} r={5} className="dot" style={{ color: s.color }} /> : null
            })}
          </g>
        )}
      </svg>
      {hover && (
        <div className="tooltip" style={{ left: tipLeft }}>
          <strong>{fmtDate(hover)}</strong>
          {series.map((s) => {
            const p = s.points.find((q) => q.date === hover)
            return p ? (
              <div key={s.id}>
                <i style={{ background: s.color }} />
                {series.length > 1 && <span>{s.name}</span>}
                <b>
                  {p.value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}
                  {unit}
                </b>
              </div>
            ) : null
          })}
        </div>
      )}
    </div>
  )
}
