import React, { useEffect, useState } from 'react'
import { Check, Copy, RefreshCw, Sparkles, X } from 'lucide-react'
import {
  api,
  CustomerRecord,
  fmtCurrency,
  fmtPct,
  OfferTone,
  resolveQuadrantLabel,
  resolveSegmentLabel,
} from '../api/client'
import { Lang, tpl, translations } from '../i18n/translations'
import {
  localizeDriverReason,
  localizeFeatureName,
  localizeRetentionOffer,
} from '../i18n/engineLocalization'
import { Badge } from './Badge'

interface CustomerDrawerProps {
  customerId: string | null
  lang: Lang
  segmentLabels?: Record<string, string>
  quadrantLabels?: Record<string, string>
  onClose: () => void
}

export const CustomerDrawer: React.FC<CustomerDrawerProps> = ({
  customerId,
  lang,
  segmentLabels,
  quadrantLabels,
  onClose,
}) => {
  const t = translations[lang]
  const [customer, setCustomer] = useState<CustomerRecord | null>(null)
  const [loading, setLoading] = useState(false)
  const [offerLoading, setOfferLoading] = useState(false)
  const [offerTone, setOfferTone] = useState<OfferTone>('balanced')
  const [maxDiscount, setMaxDiscount] = useState(25)
  const [offerUpdated, setOfferUpdated] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!customerId) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [customerId, onClose])

  useEffect(() => {
    if (!customerId) {
      setCustomer(null)
      return
    }
    setOfferTone('balanced')
    setOfferUpdated(false)
    setLoading(true)
    api
      .getCustomerDetail(customerId)
      .then(setCustomer)
      .catch(() => setCustomer(null))
      .finally(() => setLoading(false))
  }, [customerId])

  if (!customerId) return null

  const TONE_CYCLE: OfferTone[] = ['balanced', 'concierge', 'urgency', 'value_add']

  const handleRegenerateOffer = async (explicitTone?: OfferTone, explicitMaxDiscount?: number) => {
    if (!customer) return
    const currentActionTone = (customer.recommended_action as any)?.tone as OfferTone | undefined
    const nextTone =
      explicitTone ||
      (offerTone !== currentActionTone
        ? offerTone
        : TONE_CYCLE[(TONE_CYCLE.indexOf(offerTone) + 1) % TONE_CYCLE.length])
    const capDiscount = explicitMaxDiscount ?? maxDiscount
    setOfferTone(nextTone)
    setOfferLoading(true)
    try {
      const updated = await api.generateCustomerOffer(customer.customer_id, lang, capDiscount, nextTone)
      setCustomer({ ...customer, recommended_action: updated })
      setOfferUpdated(true)
      setTimeout(() => setOfferUpdated(false), 2000)
    } finally {
      setOfferLoading(false)
    }
  }

  const localizedOffer = customer ? localizeRetentionOffer(customer, lang) : null
  const offerMsg = localizedOffer ? localizedOffer.message : ''

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(offerMsg)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = offerMsg
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              {t.customers.drawerTitle}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              {customer ? customer.customer_name : customerId}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {loading || !customer ? (
            <div className="py-12 text-center text-sm text-slate-500">{t.customers.loadingProfile}</div>
          ) : (
            <>
              {/* Profile Top Summary */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-500">
                    {customer.customer_id} · {customer.country} · {customer.favorite_category}
                  </p>
                  {customer.customer_email && (
                    <p className="mt-0.5 truncate text-xs font-medium text-slate-700">
                      {customer.customer_email}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <Badge
                      variant={
                        customer.risk_tier === 'High'
                          ? 'danger'
                          : customer.risk_tier === 'Medium'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {customer.risk_tier === 'High'
                        ? t.customers.highRisk
                        : customer.risk_tier === 'Medium'
                          ? t.customers.mediumRisk
                          : t.customers.lowRisk}{' '}
                      ({fmtPct(customer.churn_probability, 0)})
                    </Badge>
                    <Badge variant="indigo">
                      {resolveQuadrantLabel(
                        customer.priority_quadrant,
                        quadrantLabels,
                        t.quadrants[customer.priority_quadrant]?.name
                      )}
                    </Badge>
                    <Badge variant="slate">
                      {resolveSegmentLabel(customer.rfm_segment, segmentLabels, lang)}
                    </Badge>
                  </div>
                </div>
                <div className="shrink-0 sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {t.customers.colClv}
                  </p>
                  <p className="mt-0.5 text-2xl font-extrabold text-slate-900 tabular-nums">
                    {fmtCurrency(customer.predicted_clv)}
                  </p>
                </div>
              </div>

              {/* Quick Stats Grid */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">{t.customers.netSpend}</p>
                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {fmtCurrency(customer.monetary_total)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">{t.customers.avgBasket}</p>
                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {fmtCurrency(customer.avg_order_value)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">{t.customers.returnRate}</p>
                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {(customer.return_rate * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">{t.customers.spendTrend}</p>
                  <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                    {customer.spend_trend_ratio <= 0.05 && customer.recency_days > 180
                      ? '0.00x'
                      : `${customer.spend_trend_ratio.toFixed(2)}x`}
                  </p>
                  {customer.spend_trend_ratio <= 0.05 && customer.recency_days > 180 && (
                    <p className="mt-0.5 text-[10px] font-semibold text-rose-600">{t.common.dormant}</p>
                  )}
                </div>
              </div>

              {/* Explainable Risk Drivers */}
              <div>
                <h3 className="text-sm font-bold text-slate-900">{t.customers.whyAtRisk}</h3>
                <p className="text-xs text-slate-500">{t.customers.whyAtRiskSub}</p>
                <div className="mt-3 space-y-2.5">
                  {customer.risk_drivers.map((d) => {
                    const isRisk = d.direction === 'increases_risk'
                    const barWidth = Math.min(100, Math.max(10, Math.abs(d.impact_pct) * 2.8))
                    return (
                      <div key={d.feature} className="rounded-lg border border-slate-200/80 p-3">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800">
                            {localizeFeatureName(d.feature, lang, d.label_en)}
                          </span>
                          <span
                            className={`font-bold tabular-nums ${isRisk ? 'text-rose-600' : 'text-emerald-600'}`}
                          >
                            {d.impact_pct > 0 ? `+${d.impact_pct}%` : `${d.impact_pct}%`}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          {localizeDriverReason(d, lang)}
                        </p>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${isRisk ? 'bg-rose-500' : 'bg-emerald-500'}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Smart Retention Action */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-indigo-950">{t.customers.recommendedAction}</h3>
                    {offerUpdated && (
                      <Badge variant="success">{t.customers.offerUpdated}</Badge>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRegenerateOffer()}
                    disabled={offerLoading}
                    className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${offerLoading ? 'animate-spin' : ''}`} />
                    {t.customers.regenerateOffer}
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                    <span>{t.customers.toneLabel}:</span>
                    <select
                      value={offerTone}
                      onChange={(e) => {
                        const next = e.target.value as OfferTone
                        setOfferTone(next)
                        handleRegenerateOffer(next, maxDiscount)
                      }}
                      className="rounded-md border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="balanced">{t.customers.toneBalanced}</option>
                      <option value="concierge">{t.customers.toneConcierge}</option>
                      <option value="urgency">{t.customers.toneUrgency}</option>
                      <option value="value_add">{t.customers.toneValueAdd}</option>
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                    <span>{t.customers.maxDiscountLabel}:</span>
                    <select
                      value={maxDiscount}
                      onChange={(e) => {
                        const nextCap = Number(e.target.value)
                        setMaxDiscount(nextCap)
                        handleRegenerateOffer(offerTone, nextCap)
                      }}
                      className="rounded-md border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 tabular-nums focus:border-indigo-500 focus:outline-none"
                    >
                      {[10, 15, 20, 25, 30].map((pct) => (
                        <option key={pct} value={pct}>
                          {pct}%
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <p className="mt-2.5 text-xs font-bold text-indigo-900">
                  {localizedOffer?.title}
                </p>
                <p className="mt-1 text-[11px] font-medium text-indigo-700">
                  {t.customers.channelLabel}: {localizedOffer?.channel} ·{' '}
                  {t.customers.discountLabel}: {customer.recommended_action.suggested_discount_pct}%
                </p>
                <div className="mt-3 rounded-lg border border-indigo-100 bg-white p-3 text-xs leading-relaxed text-slate-700">
                  {offerMsg}
                </div>
                <button
                  onClick={handleCopy}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? t.customers.copied : t.customers.copyMessage}
                </button>
              </div>

              {/* Recent Transactions */}
              {customer.recent_transactions && customer.recent_transactions.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{t.customers.recentOrders}</h3>
                  <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-3 py-2 font-semibold">{t.customers.colDate}</th>
                          <th className="px-3 py-2 font-semibold">{t.customers.colCategory}</th>
                          <th className="px-3 py-2 text-right font-semibold">{t.customers.colAmount}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {customer.recent_transactions.slice(0, 10).map((tx, idx) => (
                          <tr key={`${tx.invoice_id}-${idx}`}>
                            <td className="px-3 py-2 text-slate-600 tabular-nums">
                              <p className="font-medium text-slate-800">{tx.invoice_date}</p>
                              <p className="text-[10px] text-slate-400">{tx.invoice_id}</p>
                            </td>
                            <td className="px-3 py-2 text-slate-800">
                              <span>{tx.product_category}</span>
                              {tx.line_item_count && tx.line_item_count > 1 && (
                                <Badge variant="slate" className="ml-1.5">
                                  {tpl(t.customers.lineItemsBadge, { n: tx.line_item_count })}
                                </Badge>
                              )}
                              {tx.is_return && (
                                <Badge variant="danger" className="ml-1.5">
                                  {t.customers.returnBadge}
                                </Badge>
                              )}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-semibold tabular-nums ${
                                tx.total_amount < 0 ? 'text-rose-600' : 'text-slate-900'
                              }`}
                            >
                              {fmtCurrency(tx.total_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
