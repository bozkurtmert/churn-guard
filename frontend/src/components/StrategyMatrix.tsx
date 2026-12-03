import React from 'react'
import { ArrowUpRight } from 'lucide-react'
import {
  CartesianGrid,
  Label,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { fmtCurrency, resolveQuadrantLabel, resolveSegmentLabel } from '../api/client'
import { Lang, translations } from '../i18n/translations'

interface MatrixPoint {
  customer_id: string
  customer_name: string
  churn_probability: number
  predicted_clv: number
  priority_quadrant: string
  rfm_segment: string
}

interface MatrixSummary {
  quadrant: string
  count: number
  revenue_at_risk: number
}

const QUAD_COLORS: Record<string, string> = {
  vip_rescue: '#e11d48',
  automated_winback: '#f59e0b',
  loyalty_reward: '#4f46e5',
  low_priority: '#94a3b8',
}

export const StrategyMatrix: React.FC<{
  summary: MatrixSummary[]
  points: MatrixPoint[]
  highRiskThresholdPct?: number
  clvCutoff?: number
  lang: Lang
  segmentLabels?: Record<string, string>
  quadrantLabels?: Record<string, string>
  onSelectCustomer?: (customerId: string) => void
  onSelectQuadrant?: (quadrant: string) => void
}> = ({
  summary,
  points,
  highRiskThresholdPct = 65,
  clvCutoff,
  lang,
  segmentLabels,
  quadrantLabels,
  onSelectCustomer,
  onSelectQuadrant,
}) => {
  const t = translations[lang]
  const grouped: Record<string, MatrixPoint[]> = {
    vip_rescue: [],
    automated_winback: [],
    loyalty_reward: [],
    low_priority: [],
  }
  points.forEach((p) => {
    if (grouped[p.priority_quadrant]) grouped[p.priority_quadrant].push(p)
  })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map((s) => {
          const meta = t.quadrants[s.quadrant as keyof typeof t.quadrants]
          const displayName = resolveQuadrantLabel(s.quadrant, quadrantLabels, meta?.name)
          return (
            <button
              key={s.quadrant}
              type="button"
              onClick={() => onSelectQuadrant?.(s.quadrant)}
              className="group rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: QUAD_COLORS[s.quadrant] }}
                  />
                  <span className="text-xs font-bold text-slate-800">{displayName}</span>
                </div>
                {onSelectQuadrant && (
                  <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-indigo-600" />
                )}
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg font-bold text-slate-900 tabular-nums">{s.count}</span>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {fmtCurrency(s.revenue_at_risk)}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-500">{meta?.desc}</p>
            </button>
          )
        })}
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 14, right: 20, bottom: 28, left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              type="number"
              dataKey="churn_probability"
              name={t.overview.churnRiskAxis}
              unit="%"
              domain={[0, 100]}
              tick={{ fontSize: 11, fill: '#64748b' }}
            >
              <Label
                value={`${t.overview.churnRiskAxis} (%)`}
                position="insideBottom"
                offset={-14}
                style={{ fontSize: 11, fontWeight: 600, fill: '#64748b' }}
              />
            </XAxis>
            <YAxis
              type="number"
              dataKey="predicted_clv"
              name={t.overview.estAnnualValue}
              width={72}
              tickFormatter={(v) => fmtCurrency(v)}
              tick={{ fontSize: 11, fill: '#64748b' }}
            >
              <Label
                value={t.overview.estAnnualValue}
                angle={-90}
                position="insideLeft"
                offset={-8}
                style={{ textAnchor: 'middle', fontSize: 11, fontWeight: 600, fill: '#64748b' }}
              />
            </YAxis>
            <ZAxis range={[45, 45]} />
            <ReferenceLine x={highRiskThresholdPct} stroke="#94a3b8" strokeDasharray="4 4" />
            {clvCutoff !== undefined && clvCutoff > 0 && (
              <ReferenceLine y={clvCutoff} stroke="#94a3b8" strokeDasharray="4 4" />
            )}
            <Tooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const p = payload[0].payload as MatrixPoint
                return (
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                    <p className="font-bold text-slate-900">{p.customer_name}</p>
                    <p className="text-slate-500">
                      {p.customer_id} · {resolveSegmentLabel(p.rfm_segment, segmentLabels, lang)}
                    </p>
                    <p className="mt-1 font-semibold text-rose-600">
                      {t.overview.churnRiskAxis}: {p.churn_probability}%
                    </p>
                    <p className="font-semibold text-indigo-600">
                      {t.overview.estAnnualValue}: {fmtCurrency(p.predicted_clv)}
                    </p>
                  </div>
                )
              }}
            />
            {Object.entries(grouped).map(([quad, pts]) => (
              <Scatter
                key={quad}
                name={quad}
                data={pts}
                fill={QUAD_COLORS[quad]}
                fillOpacity={0.78}
                onClick={(entry: any) => {
                  if (entry?.customer_id && onSelectCustomer) onSelectCustomer(entry.customer_id)
                }}
                style={{ cursor: onSelectCustomer ? 'pointer' : 'default' }}
              />
            ))}
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
