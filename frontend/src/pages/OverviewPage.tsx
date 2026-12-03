import React from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  Crown,
  HeartPulse,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { DashboardOverview, fmtCurrency, fmtNumber, fmtPct, resolveSegmentLabel } from '../api/client'
import { CohortHeatmap } from '../components/CohortHeatmap'
import { KpiCard } from '../components/KpiCard'
import { PageId } from '../components/Sidebar'
import { StrategyMatrix } from '../components/StrategyMatrix'
import { localizeModelName } from '../i18n/engineLocalization'
import { Lang, translations } from '../i18n/translations'

export interface CustomerDrilldownFilters {
  search?: string
  riskTier?: string
  quadrant?: string
  segment?: string
  minProb?: number
  maxProb?: number
}

interface OverviewPageProps {
  data: DashboardOverview
  lang: Lang
  segmentLabels: Record<string, string>
  quadrantLabels: Record<string, string>
  onSelectCustomer: (customerId: string) => void
  onNavigatePage: (page: PageId) => void
  onDrillDownCustomers: (filters: CustomerDrilldownFilters) => void
}

const DIST_COLORS = ['#10b981', '#34d399', '#f59e0b', '#fb7185', '#e11d48']

export const OverviewPage: React.FC<OverviewPageProps> = ({
  data,
  lang,
  segmentLabels,
  quadrantLabels,
  onSelectCustomer,
  onNavigatePage,
  onDrillDownCustomers,
}) => {
  const t = translations[lang]
  const { kpis } = data
  const labeledRfmSegments = data.rfm_segments.map((s) => ({
    ...s,
    display_segment: resolveSegmentLabel(s.segment, segmentLabels, lang),
  }))

  const driftLabel =
    kpis.drift_status === 'stable'
      ? t.kpi.driftStable
      : kpis.drift_status === 'moderate'
        ? t.kpi.driftModerate
        : t.kpi.driftSignificant

  const handleRiskBarClick = (entry: any) => {
    const range: string = entry?.range || ''
    if (range === '0-20%') {
      onDrillDownCustomers({ minProb: 0, maxProb: 0.2 })
    } else if (range === '20-40%') {
      onDrillDownCustomers({ minProb: 0.2, maxProb: 0.4 })
    } else if (range === '40-60%') {
      onDrillDownCustomers({ minProb: 0.4, maxProb: 0.6 })
    } else if (range === '60-80%') {
      onDrillDownCustomers({ minProb: 0.6, maxProb: 0.8 })
    } else if (range === '80-100%') {
      onDrillDownCustomers({ minProb: 0.8, maxProb: 1.0 })
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">{t.overview.title}</h2>
        <p className="mt-1 text-sm text-slate-500">{t.overview.subtitle}</p>
      </div>

      {/* Interactive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          title={t.kpi.revenueAtRisk}
          value={fmtCurrency(kpis.revenue_at_risk)}
          subtitle={`${t.kpi.totalAnnualValue}: ${fmtCurrency(kpis.total_predicted_clv)}`}
          icon={Banknote}
          accent="rose"
          onClick={() => onNavigatePage('simulator')}
          actionHint={t.kpi.openSimulator}
        />
        <KpiCard
          title={t.kpi.highRiskCustomers}
          value={fmtNumber(kpis.high_risk_count, lang)}
          subtitle={t.kpi.ofTotal.replace('{total}', fmtNumber(kpis.total_customers, lang))}
          icon={AlertTriangle}
          accent="amber"
          onClick={() => onDrillDownCustomers({ riskTier: 'High' })}
          actionHint={t.kpi.viewCustomers}
        />
        <KpiCard
          title={t.kpi.vipRescue}
          value={fmtNumber(kpis.vip_rescue_count, lang)}
          subtitle={t.kpi.urgentOutreach}
          icon={Crown}
          accent="indigo"
          onClick={() => onDrillDownCustomers({ quadrant: 'vip_rescue' })}
          actionHint={t.kpi.inspectVips}
        />
        <KpiCard
          title={t.kpi.avgChurnRisk}
          value={fmtPct(kpis.avg_churn_risk, 1)}
          subtitle={`${t.common.medium}: ${fmtNumber(kpis.medium_risk_count, lang)} · ${t.common.low}: ${fmtNumber(kpis.low_risk_count, lang)}`}
          icon={TrendingUp}
          accent="slate"
          onClick={() => onDrillDownCustomers({})}
          actionHint={t.kpi.allCustomers}
        />
        <KpiCard
          title={t.kpi.modelAuc}
          value={`${(kpis.model_roc_auc * 100).toFixed(1)}%`}
          subtitle={`${localizeModelName(kpis.model_name, lang)} · ${driftLabel}`}
          icon={Activity}
          accent="emerald"
          onClick={() => onNavigatePage('dataMlops')}
          actionHint={t.kpi.modelHub}
        />
        <KpiCard
          title={t.kpi.dataHealth}
          value={`${kpis.data_health_score.toFixed(0)}/100`}
          subtitle={
            data.active_dataset
              ? `${fmtNumber(data.active_dataset.row_count, lang)} ${t.kpi.transactionsLabel}`
              : ''
          }
          icon={HeartPulse}
          accent="emerald"
          onClick={() => onNavigatePage('dataMlops')}
          actionHint={t.kpi.dataHealthHint}
        />
      </div>

      {/* Row 2: Risk Distribution + Customer Behavior Segments */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">{t.overview.riskDistTitle}</h3>
          <p className="text-xs text-slate-500">{t.overview.riskDistSub}</p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.risk_distribution} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="range" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(val: any, name: string) =>
                    name === 'count'
                      ? [val, t.overview.customersLabel]
                      : [fmtCurrency(val), t.overview.estAnnualValue]
                  }
                  contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                />
                <Bar
                  dataKey="count"
                  radius={[6, 6, 0, 0]}
                  style={{ cursor: 'pointer' }}
                  onClick={(entry) => handleRiskBarClick(entry)}
                >
                  {data.risk_distribution.map((_, idx) => (
                    <Cell key={idx} fill={DIST_COLORS[idx % DIST_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">{t.overview.rfmTitle}</h3>
          <p className="text-xs text-slate-500">{t.overview.rfmSub}</p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={labeledRfmSegments}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => fmtCurrency(v)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                />
                <YAxis
                  type="category"
                  dataKey="display_segment"
                  width={136}
                  tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                />
                <Tooltip
                  formatter={(val: any) => [fmtCurrency(Number(val)), t.overview.revenueLabel]}
                  contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                />
                <Bar
                  dataKey="revenue_at_risk"
                  fill="#4f46e5"
                  radius={[0, 6, 6, 0]}
                  style={{ cursor: 'pointer' }}
                  onClick={(entry: any) => {
                    if (entry?.segment) onDrillDownCustomers({ segment: entry.segment })
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: 2x2 Customer Value x Risk Strategy Matrix */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900">{t.overview.matrixTitle}</h3>
        <p className="text-xs text-slate-500">{t.overview.matrixSub}</p>
        <div className="mt-4">
          <StrategyMatrix
            summary={data.priority_matrix.summary}
            points={data.priority_matrix.points}
            highRiskThresholdPct={data.priority_matrix.high_risk_threshold_pct}
            clvCutoff={data.priority_matrix.clv_cutoff}
            lang={lang}
            segmentLabels={segmentLabels}
            quadrantLabels={quadrantLabels}
            onSelectCustomer={onSelectCustomer}
            onSelectQuadrant={(quad) => onDrillDownCustomers({ quadrant: quad })}
          />
        </div>
      </div>

      {/* Row 4: Cohort Retention Heatmap + Clickable Category Risk */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs xl:col-span-7">
          <h3 className="text-sm font-bold text-slate-900">{t.overview.cohortTitle}</h3>
          <p className="text-xs text-slate-500">{t.overview.cohortSub}</p>
          <div className="mt-4">
            <CohortHeatmap rows={data.cohort_retention} lang={lang} />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs xl:col-span-5">
          <h3 className="text-sm font-bold text-slate-900">{t.overview.categoryTitle}</h3>
          <p className="text-xs text-slate-500">{t.overview.categorySub}</p>
          <div className="mt-4 space-y-2.5">
            {data.category_risk.map((cat) => {
              const maxRev = Math.max(...data.category_risk.map((c) => c.revenue_at_risk), 1)
              const pct = Math.max(6, (cat.revenue_at_risk / maxRev) * 100)
              return (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => onDrillDownCustomers({ search: cat.category })}
                  className="group block w-full rounded-lg p-1.5 text-left transition hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800 group-hover:text-indigo-700">
                      {cat.category}
                      <ArrowUpRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {fmtCurrency(cat.revenue_at_risk)}{' '}
                      <span className="font-normal text-slate-400">
                        ({cat.avg_risk_pct}% {t.overview.avgRiskLabel})
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
