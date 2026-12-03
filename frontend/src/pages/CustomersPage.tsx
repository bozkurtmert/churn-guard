import React, { useEffect, useState } from 'react'
import { AlertCircle, ArrowDownUp, Download, Eye, RotateCcw, Search, X } from 'lucide-react'
import {
  api,
  CustomerRecord,
  DEFAULT_SEGMENT_LABELS,
  fmtCurrency,
  fmtNumber,
  fmtPct,
  resolveQuadrantLabel,
  resolveSegmentLabel,
} from '../api/client'
import { Badge } from '../components/Badge'
import { Lang, tpl, translations } from '../i18n/translations'
import { CustomerDrilldownFilters } from './OverviewPage'

interface CustomersPageProps {
  lang: Lang
  segmentLabels: Record<string, string>
  quadrantLabels: Record<string, string>
  initialFilters?: CustomerDrilldownFilters | null
  onSelectCustomer: (customerId: string) => void
  refreshTrigger: number
}

const ALL_SEGMENT_KEYS = Object.keys(DEFAULT_SEGMENT_LABELS)

export const CustomersPage: React.FC<CustomersPageProps> = ({
  lang,
  segmentLabels,
  quadrantLabels,
  initialFilters,
  onSelectCustomer,
  refreshTrigger,
}) => {
  const t = translations[lang]
  const [items, setItems] = useState<CustomerRecord[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const pageSize = 15

  const [search, setSearch] = useState(initialFilters?.search || '')
  const [riskTier, setRiskTier] = useState(initialFilters?.riskTier || 'all')
  const [quadrant, setQuadrant] = useState(initialFilters?.quadrant || 'all')
  const [segment, setSegment] = useState(initialFilters?.segment || 'all')
  const [minProb, setMinProb] = useState<number | undefined>(initialFilters?.minProb)
  const [maxProb, setMaxProb] = useState<number | undefined>(initialFilters?.maxProb)
  const [sortBy, setSortBy] = useState('churn_probability')
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc')
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState<'xlsx' | 'csv' | null>(null)
  const [exportErr, setExportErr] = useState<string | null>(null)

  useEffect(() => {
    if (!initialFilters) return
    setSearch(initialFilters.search || '')
    setRiskTier(initialFilters.riskTier || 'all')
    setQuadrant(initialFilters.quadrant || 'all')
    setSegment(initialFilters.segment || 'all')
    setMinProb(initialFilters.minProb)
    setMaxProb(initialFilters.maxProb)
    setPage(1)
  }, [initialFilters])

  useEffect(() => {
    setLoading(true)
    const timer = setTimeout(() => {
      api
        .getCustomers({
          search,
          risk_tier: riskTier,
          quadrant,
          segment,
          min_prob: minProb,
          max_prob: maxProb,
          sort_by: sortBy,
          sort_dir: sortDir,
          page,
          page_size: pageSize,
        })
        .then((res) => {
          setItems(res.items)
          setTotal(res.total)
        })
        .finally(() => setLoading(false))
    }, 150)
    return () => clearTimeout(timer)
  }, [search, riskTier, quadrant, segment, minProb, maxProb, sortBy, sortDir, page, refreshTrigger])

  const hasActiveFilters =
    Boolean(search) ||
    riskTier !== 'all' ||
    quadrant !== 'all' ||
    segment !== 'all' ||
    minProb !== undefined ||
    maxProb !== undefined

  const clearFilters = () => {
    setSearch('')
    setRiskTier('all')
    setQuadrant('all')
    setSegment('all')
    setMinProb(undefined)
    setMaxProb(undefined)
    setPage(1)
  }

  const handleExport = async (format: 'xlsx' | 'csv') => {
    setExportErr(null)
    setExporting(format)
    try {
      await api.downloadCustomersExport(format, {
        search,
        risk_tier: riskTier,
        quadrant,
        segment,
        min_prob: minProb,
        max_prob: maxProb,
        lang,
      })
    } catch (err: any) {
      setExportErr(err?.message || t.customers.exportError)
    } finally {
      setExporting(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)

  const quadrantVariant = (q: string) => {
    if (q === 'vip_rescue') return 'danger'
    if (q === 'automated_winback') return 'warning'
    if (q === 'loyalty_reward') return 'indigo'
    return 'slate'
  }

  return (
    <div className="space-y-5">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{t.customers.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{t.customers.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting === 'xlsx' ? t.common.saving : t.customers.exportExcel}
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting === 'csv' ? t.common.saving : t.customers.exportCsv}
          </button>
        </div>
      </div>

      {exportErr && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{exportErr}</span>
        </div>
      )}

      {/* Filters */}
      <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[260px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder={t.customers.searchPlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={riskTier}
            onChange={(e) => {
              setRiskTier(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">{t.customers.allRisks}</option>
            <option value="High">{t.customers.highRisk}</option>
            <option value="Medium">{t.customers.mediumRisk}</option>
            <option value="Low">{t.customers.lowRisk}</option>
          </select>

          <select
            value={quadrant}
            onChange={(e) => {
              setQuadrant(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">{t.customers.allQuadrants}</option>
            <option value="vip_rescue">{resolveQuadrantLabel('vip_rescue', quadrantLabels, t.quadrants.vip_rescue.name)}</option>
            <option value="automated_winback">{resolveQuadrantLabel('automated_winback', quadrantLabels, t.quadrants.automated_winback.name)}</option>
            <option value="loyalty_reward">{resolveQuadrantLabel('loyalty_reward', quadrantLabels, t.quadrants.loyalty_reward.name)}</option>
            <option value="low_priority">{resolveQuadrantLabel('low_priority', quadrantLabels, t.quadrants.low_priority.name)}</option>
          </select>

          <select
            value={segment}
            onChange={(e) => {
              setSegment(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">{t.customers.allSegments}</option>
            {ALL_SEGMENT_KEYS.map((key) => (
              <option key={key} value={key}>
                {resolveSegmentLabel(key, segmentLabels, lang)}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value)
                setPage(1)
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="churn_probability">{t.customers.sortRisk}</option>
              <option value="predicted_clv">{t.customers.sortClv}</option>
              <option value="monetary_total">{t.customers.sortSpend}</option>
              <option value="recency_days">{t.customers.sortRecency}</option>
            </select>
            <button
              type="button"
              title={sortDir === 'desc' ? t.customers.sortDesc : t.customers.sortAsc}
              onClick={() => {
                setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
                setPage(1)
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {sortDir === 'desc' ? t.customers.sortDesc : t.customers.sortAsc}
              </span>
            </button>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.customers.resetFilters}
            </button>
          )}
        </div>

        {(minProb !== undefined || maxProb !== undefined) && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMinProb(undefined)
                setMaxProb(undefined)
                setPage(1)
              }}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <span>
                {tpl(t.customers.probRangeChip, {
                  min: Math.round((minProb ?? 0) * 100),
                  max: Math.round((maxProb ?? 1) * 100),
                })}
              </span>
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">{t.customers.colCustomer}</th>
                <th className="px-4 py-3">{t.customers.colRisk}</th>
                <th className="px-4 py-3">{t.customers.colQuadrant}</th>
                <th className="px-4 py-3">{t.customers.colSegment}</th>
                <th className="px-4 py-3 text-right">{t.customers.colClv}</th>
                <th className="px-4 py-3 text-right">{t.customers.colRecency}</th>
                <th className="px-4 py-3 text-right">{t.customers.colOrders}</th>
                <th className="px-4 py-3 text-right">{t.customers.colAction}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-4 py-3.5">
                      <div className="h-3.5 w-32 rounded bg-slate-200" />
                      <div className="mt-1.5 h-2.5 w-24 rounded bg-slate-100" />
                    </td>
                    <td className="px-4 py-3.5"><div className="h-5 w-14 rounded-full bg-slate-200" /></td>
                    <td className="px-4 py-3.5"><div className="h-5 w-24 rounded-full bg-slate-200" /></td>
                    <td className="px-4 py-3.5"><div className="h-3.5 w-24 rounded bg-slate-100" /></td>
                    <td className="px-4 py-3.5 text-right"><div className="ml-auto h-3.5 w-16 rounded bg-slate-200" /></td>
                    <td className="px-4 py-3.5 text-right"><div className="ml-auto h-3.5 w-16 rounded bg-slate-100" /></td>
                    <td className="px-4 py-3.5 text-right"><div className="ml-auto h-3.5 w-8 rounded bg-slate-100" /></td>
                    <td className="px-4 py-3.5 text-right"><div className="ml-auto h-7 w-16 rounded bg-slate-200" /></td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    {t.customers.noCustomers}
                  </td>
                </tr>
              ) : (
                items.map((c) => (
                  <tr
                    key={c.customer_id}
                    onClick={() => onSelectCustomer(c.customer_id)}
                    className="cursor-pointer transition hover:bg-slate-50/90"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{c.customer_name}</p>
                      <p className="text-xs text-slate-500">
                        {c.customer_id} · {c.favorite_category}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            c.risk_tier === 'High'
                              ? 'danger'
                              : c.risk_tier === 'Medium'
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {fmtPct(c.churn_probability, 0)}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={quadrantVariant(c.priority_quadrant)}>
                        {resolveQuadrantLabel(
                          c.priority_quadrant,
                          quadrantLabels,
                          t.quadrants[c.priority_quadrant]?.name
                        )}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {resolveSegmentLabel(c.rfm_segment, segmentLabels, lang)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {fmtCurrency(c.predicted_clv)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600 tabular-nums">
                      {t.customers.daysAgo.replace('{n}', String(Math.round(c.recency_days)))}
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-medium text-slate-700 tabular-nums">
                      {c.frequency}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectCustomer(c.customer_id)
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {t.customers.colAction}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/50 px-4 py-3 text-xs text-slate-600">
          <span>
            {loading && items.length === 0
              ? t.common.loading
              : t.customers.showing
                  .replace('{from}', fmtNumber(from, lang))
                  .replace('{to}', fmtNumber(to, lang))
                  .replace('{total}', fmtNumber(total, lang))}
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              {t.customers.prev}
            </button>
            <span className="font-semibold tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-md border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              {t.customers.next}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
