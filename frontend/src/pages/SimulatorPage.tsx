import React, { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, ChevronRight, Play, PlusCircle, Trash2, TrendingDown, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  api,
  fmtCurrency,
  fmtNumber,
  fmtPct,
  getActiveCurrencySymbol,
  resolveQuadrantLabel,
} from '../api/client'
import { Badge } from '../components/Badge'
import { ConfirmImpactConfig, ConfirmImpactModal } from '../components/ConfirmImpactModal'
import { Lang, tpl, translations } from '../i18n/translations'

interface SimulatorPageProps {
  lang: Lang
  quadrantLabels: Record<string, string>
  highRiskThreshold?: number
  onSelectCustomer: (customerId: string) => void
}

const WrappedAxisTick: React.FC<any> = ({ x, y, payload }) => {
  const words = String(payload?.value || '').split(' ')
  const lines: string[] = []
  let current = ''
  for (const w of words) {
    if (current && (current + ' ' + w).length > 16) {
      lines.push(current)
      current = w
    } else {
      current = current ? `${current} ${w}` : w
    }
  }
  if (current) lines.push(current)

  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={0} dy={12} textAnchor="middle" fill="#64748b" fontSize={11}>
        {lines.slice(0, 2).map((line, i) => (
          <tspan key={i} x={0} dy={i === 0 ? 0 : 13}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  )
}

export const SimulatorPage: React.FC<SimulatorPageProps> = ({
  lang,
  quadrantLabels,
  highRiskThreshold = 0.65,
  onSelectCustomer,
}) => {
  const t = translations[lang]

  const [riskThreshold, setRiskThreshold] = useState(highRiskThreshold)
  const [discountPct, setDiscountPct] = useState(15)
  const [saveRate, setSaveRate] = useState(0.28)
  const [fixedCost, setFixedCost] = useState(250)
  const [minClv, setMinClv] = useState(0)
  const [quadrant, setQuadrant] = useState('vip_rescue')

  const [sim, setSim] = useState<any>(null)
  const [campaigns, setCampaigns] = useState<any[]>([])
  const [campaignName, setCampaignName] = useState('')
  const [campaignNote, setCampaignNote] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [confirmModal, setConfirmModal] = useState<ConfirmImpactConfig | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyDelete, setBusyDelete] = useState(false)

  useEffect(() => {
    setRiskThreshold(highRiskThreshold)
  }, [highRiskThreshold])

  const loadCampaigns = () => {
    api.getCampaigns().then(setCampaigns).catch(() => {})
  }

  useEffect(() => {
    loadCampaigns()
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      api
        .simulateRoi({
          risk_threshold: riskThreshold,
          discount_pct: discountPct,
          expected_save_rate: saveRate,
          campaign_fixed_cost: fixedCost,
          min_clv: minClv,
          quadrant_filter: quadrant === 'all' ? null : quadrant,
        })
        .then(setSim)
        .catch(() => {})
    }, 120)
    return () => clearTimeout(timer)
  }, [riskThreshold, discountPct, saveRate, fixedCost, minClv, quadrant])

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault()
    setNameError(null)
    setFeedback(null)
    const trimmedName = campaignName.trim()
    if (trimmedName.length < 2) {
      setNameError(t.simulator.nameRequiredErr)
      return
    }
    setSaving(true)
    try {
      await api.createCampaign({
        name: trimmedName,
        target_segment:
          quadrant === 'all'
            ? t.simulator.allCustomers
            : resolveQuadrantLabel(
                quadrant,
                quadrantLabels,
                t.quadrants[quadrant as keyof typeof t.quadrants]?.name
              ),
        risk_threshold: riskThreshold,
        discount_pct: discountPct,
        expected_save_rate: saveRate,
        campaign_fixed_cost: fixedCost,
        min_clv: minClv,
        quadrant_filter: quadrant === 'all' ? null : quadrant,
        message_template: campaignNote.trim(),
      })
      setCampaignName('')
      setCampaignNote('')
      setFeedback({ type: 'ok', text: t.simulator.campaignSavedToast })
      loadCampaigns()
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  const handleStatusChange = async (id: number, status: 'draft' | 'active' | 'completed') => {
    setFeedback(null)
    try {
      await api.updateCampaignStatus(id, status)
      setFeedback({ type: 'ok', text: t.simulator.campaignUpdatedToast })
      loadCampaigns()
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message })
    }
  }

  const handleDeleteRequest = (camp: any) => {
    setConfirmModal({
      title: t.simulator.deleteConfirmTitle,
      intro: t.confirmModal.destructiveIntro,
      danger: true,
      impacts: [tpl(t.simulator.deleteConfirmImpact, { name: camp.name })],
      confirmLabel: t.simulator.deleteConfirmBtn,
      onConfirm: async () => {
        setBusyDelete(true)
        try {
          await api.deleteCampaign(camp.id)
          setConfirmModal(null)
          setFeedback({ type: 'ok', text: t.simulator.campaignDeletedToast })
          loadCampaigns()
        } catch (err: any) {
          setConfirmModal(null)
          setFeedback({ type: 'err', text: err.message })
        } finally {
          setBusyDelete(false)
        }
      },
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">{t.simulator.title}</h2>
        <p className="mt-1 text-sm text-slate-500">{t.simulator.subtitle}</p>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Sliders Panel */}
        <div className="space-y-5 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs xl:col-span-5">
          <h3 className="text-sm font-bold text-slate-900">{t.simulator.controlsTitle}</h3>

          <div>
            <div className="flex justify-between text-xs font-medium">
              <span className="text-slate-600">{t.simulator.quadrantFilter}</span>
            </div>
            <select
              value={quadrant}
              onChange={(e) => setQuadrant(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
            >
              <option value="all">{t.simulator.allCustomers}</option>
              <option value="vip_rescue">{resolveQuadrantLabel('vip_rescue', quadrantLabels, t.quadrants.vip_rescue.name)}</option>
              <option value="automated_winback">{resolveQuadrantLabel('automated_winback', quadrantLabels, t.quadrants.automated_winback.name)}</option>
              <option value="loyalty_reward">{resolveQuadrantLabel('loyalty_reward', quadrantLabels, t.quadrants.loyalty_reward.name)}</option>
              <option value="low_priority">{resolveQuadrantLabel('low_priority', quadrantLabels, t.quadrants.low_priority.name)}</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium">
              <span className="text-slate-600">{t.simulator.riskThreshold}</span>
              <span className="font-bold text-indigo-600 tabular-nums">
                {Math.round(riskThreshold * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={0.9}
              step={0.05}
              value={riskThreshold}
              onChange={(e) => setRiskThreshold(Number(e.target.value))}
              className="mt-2 w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium">
              <span className="text-slate-600">{t.simulator.discountPct}</span>
              <span className="font-bold text-indigo-600 tabular-nums">{discountPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={discountPct}
              onChange={(e) => setDiscountPct(Number(e.target.value))}
              className="mt-2 w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium">
              <span className="text-slate-600">{t.simulator.saveRate}</span>
              <span className="font-bold text-emerald-600 tabular-nums">
                {Math.round(saveRate * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.65}
              step={0.02}
              value={saveRate}
              onChange={(e) => setSaveRate(Number(e.target.value))}
              className="mt-2 w-full accent-emerald-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600">{t.simulator.fixedCost}</label>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-3 top-2 text-xs font-bold text-slate-400">
                  {getActiveCurrencySymbol()}
                </span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={fixedCost}
                  onChange={(e) => setFixedCost(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-3 text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">{t.simulator.minClv}</label>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-3 top-2 text-xs font-bold text-slate-400">
                  {getActiveCurrencySymbol()}
                </span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={minClv}
                  onChange={(e) => setMinClv(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-3 text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Save Campaign Form */}
          <form onSubmit={handleSaveCampaign} noValidate className="space-y-3 border-t border-slate-200 pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              {t.simulator.saveCampaignTitle}
            </h4>
            <div>
              <input
                type="text"
                value={campaignName}
                onChange={(e) => {
                  setCampaignName(e.target.value)
                  if (nameError) setNameError(null)
                }}
                placeholder={t.placeholders.campaignName}
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                  nameError ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-indigo-500'
                }`}
              />
              {nameError && (
                <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{nameError}</span>
                </p>
              )}
            </div>
            <textarea
              rows={2}
              value={campaignNote}
              onChange={(e) => setCampaignNote(e.target.value)}
              placeholder={t.placeholders.campaignMessage}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <PlusCircle className="h-4 w-4" />
              {t.simulator.createCampaign}
            </button>
          </form>
        </div>

        {/* Simulation Financial Output */}
        <div className="space-y-6 xl:col-span-7">
          {sim && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">
                    {t.simulator.targetedCount}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                    {fmtNumber(sim.target_customer_count, lang)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t.simulator.expectedSaved}: <strong>{fmtNumber(sim.expected_saved_customers, lang)}</strong>
                  </p>
                </div>

                <div className="rounded-lg bg-emerald-50/70 p-4">
                  <p className="text-[11px] font-semibold uppercase text-emerald-700">
                    {t.simulator.projectedRevenue}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums">
                    {fmtCurrency(sim.projected_saved_revenue)}
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-700/80">
                    {t.simulator.totalCost}: {fmtCurrency(sim.total_campaign_cost)}
                  </p>
                </div>

                <div className={`rounded-lg p-4 ${sim.net_revenue_impact < 0 ? 'bg-rose-50' : 'bg-indigo-50'}`}>
                  <p className={`text-[11px] font-semibold uppercase ${sim.net_revenue_impact < 0 ? 'text-rose-700' : 'text-indigo-700'}`}>
                    {t.simulator.projectedRoi}
                  </p>
                  <p className={`mt-1 flex items-center gap-1 text-2xl font-extrabold tabular-nums ${sim.net_revenue_impact < 0 ? 'text-rose-700' : 'text-indigo-700'}`}>
                    {sim.net_revenue_impact < 0 ? <TrendingDown className="h-5 w-5" /> : <TrendingUp className="h-5 w-5" />}
                    {sim.projected_roi_pct.toFixed(0)}%
                  </p>
                  <p className={`mt-0.5 text-xs ${sim.net_revenue_impact < 0 ? 'text-rose-700/80' : 'text-indigo-700/80'}`}>
                    {t.simulator.netImpact}: {fmtCurrency(sim.net_revenue_impact)}
                  </p>
                </div>
              </div>

              {/* Financial Breakdown Chart */}
              <div className="mt-5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t.simulator.chartTitle}
                </h4>
                <div className="mt-2 h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { name: t.simulator.atRiskLabel, value: sim.at_risk_revenue, fill: '#f59e0b' },
                        { name: t.simulator.projectedRevenue, value: sim.projected_saved_revenue, fill: '#10b981' },
                        { name: t.simulator.totalCost, value: sim.total_campaign_cost, fill: '#64748b' },
                        {
                          name: t.simulator.netImpact,
                          value: sim.net_revenue_impact,
                          fill: sim.net_revenue_impact < 0 ? '#e11d48' : '#4f46e5',
                        },
                      ]}
                      margin={{ top: 8, right: 12, left: 6, bottom: 12 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" interval={0} height={40} tick={<WrappedAxisTick />} />
                      <YAxis tickFormatter={(v) => fmtCurrency(v)} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        formatter={(val: any) => [fmtCurrency(Number(val)), '']}
                        contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                      />
                      <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                        {[0, 1, 2, 3].map((idx) => (
                          <Cell
                            key={idx}
                            fill={
                              idx === 0
                                ? '#f59e0b'
                                : idx === 1
                                  ? '#10b981'
                                  : idx === 2
                                    ? '#64748b'
                                    : sim.net_revenue_impact < 0
                                      ? '#e11d48'
                                      : '#4f46e5'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs">
                <span className="text-slate-600">{t.simulator.breakEven}</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {sim.break_even_save_rate_pct}%
                </span>
              </div>

              {sim.top_targets?.length > 0 && (
                <div className="mt-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {t.simulator.topTargets}
                  </h4>
                  <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {sim.top_targets.map((c: any) => (
                      <button
                        key={c.customer_id}
                        type="button"
                        onClick={() => onSelectCustomer(c.customer_id)}
                        className="group flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <div>
                          <span className="font-semibold text-slate-900 group-hover:text-indigo-700">
                            {c.customer_name}
                          </span>
                          <span className="ml-2 text-slate-400">{c.customer_id}</span>
                        </div>
                        <div className="flex items-center gap-2.5 tabular-nums">
                          <Badge variant="danger">{fmtPct(c.churn_probability, 0)}</Badge>
                          <span className="font-bold text-slate-900">
                            {fmtCurrency(c.predicted_clv)}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-indigo-600" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Campaigns Table */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900">{t.simulator.campaignsList}</h3>
            {campaigns.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">{t.simulator.noCampaigns}</p>
            ) : (
              <div className="mt-4 space-y-3">
                {campaigns.map((camp) => (
                  <div
                    key={camp.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-slate-900">{camp.name}</h4>
                        <Badge
                          variant={
                            camp.status === 'completed'
                              ? 'success'
                              : camp.status === 'active'
                                ? 'indigo'
                                : 'slate'
                          }
                        >
                          {camp.status === 'completed'
                            ? t.simulator.statusCompleted
                            : camp.status === 'active'
                              ? t.simulator.statusActive
                              : t.simulator.statusDraft}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {camp.target_segment} · {camp.target_customer_count} {t.common.customers} ·{' '}
                        {camp.discount_pct}% {t.simulator.discountUnit} · {t.simulator.estRescue}:{' '}
                        <strong className="text-emerald-700">
                          {fmtCurrency(camp.projected_saved_revenue)}
                        </strong>{' '}
                        ({t.simulator.returnLabel}: {camp.projected_roi_pct}%)
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {camp.status === 'draft' && (
                        <button
                          onClick={() => handleStatusChange(camp.id, 'active')}
                          className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <Play className="h-3 w-3" /> {t.simulator.activateBtn}
                        </button>
                      )}
                      {camp.status === 'active' && (
                        <button
                          onClick={() => handleStatusChange(camp.id, 'completed')}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3 w-3" /> {t.simulator.completeBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteRequest(camp)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmImpactModal
        config={confirmModal}
        lang={lang}
        busy={busyDelete}
        onClose={() => setConfirmModal(null)}
      />
    </div>
  )
}
