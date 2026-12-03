import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Database,
  FlaskConical,
  FolderTree,
  Plus,
  ShieldAlert,
  Sliders,
  Tags,
  Trash2,
  X,
} from 'lucide-react'
import {
  api,
  CategoryMode,
  CategoryRule,
  CurrencyCode,
  DEFAULT_SEGMENT_LABELS,
  resolveSegmentLabel,
  SUPPORTED_CURRENCIES,
  WorkspacePreferences,
} from '../api/client'
import {
  getDefaultCurrencyForLang,
  Lang,
  SUPPORTED_LANGUAGES,
  tpl,
  translations,
} from '../i18n/translations'
import { CategoryConflictResolver } from './CategoryConflictResolver'

interface SetupWizardModalProps {
  initialPrefs: WorkspacePreferences
  onClose: () => void
  onComplete: (prefs: WorkspacePreferences, goToUpload?: boolean) => Promise<void> | void
}

const RFM_KEYS = Object.keys(DEFAULT_SEGMENT_LABELS)

export const SetupWizardModal: React.FC<SetupWizardModalProps> = ({
  initialPrefs,
  onClose,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [saving, setSaving] = useState(false)

  const [lang, setLang] = useState<Lang>(initialPrefs.lang)
  const [companyName, setCompanyName] = useState(initialPrefs.companyName || '')
  const [currency, setCurrency] = useState<CurrencyCode>(() => {
    if (!initialPrefs.setupCompleted && initialPrefs.currency === 'USD' && initialPrefs.lang !== 'en') {
      return getDefaultCurrencyForLang(initialPrefs.lang)
    }
    return initialPrefs.currency
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, saving])

  const [selectedSector, setSelectedSector] = useState<'grocery' | 'retail' | 'apparel' | 'b2b' | null>(null)
  const [churnWindowDays, setChurnWindowDays] = useState(initialPrefs.churnWindowDays || 60)
  const [highRiskThreshold, setHighRiskThreshold] = useState(initialPrefs.highRiskThreshold || 0.65)
  const [vipClvPercentile, setVipClvPercentile] = useState(initialPrefs.vipClvPercentile || 0.6)

  const [categoryMode, setCategoryMode] = useState<CategoryMode>(
    initialPrefs.categoryMode || 'column_or_rules'
  )
  const [categoryRules, setCategoryRules] = useState<CategoryRule[]>(
    initialPrefs.categoryRules || []
  )
  const [newCatName, setNewCatName] = useState('')
  const [newCatKeywords, setNewCatKeywords] = useState('')
  const [testText, setTestText] = useState('')
  const [testResult, setTestResult] = useState<{
    status: 'matched' | 'unmatched' | 'ambiguous'
    detected_category: string | null
    matched_by_rule: boolean
    matched_keyword: string | null
    matches: Array<{ category: string; matched_keywords: string[] }>
  } | null>(null)

  const [segmentLabels, setSegmentLabels] = useState<Record<string, string>>(
    initialPrefs.segmentLabels
  )

  const t = translations[lang]

  const handleAddCategoryRule = () => {
    const trimmed = newCatName.trim()
    if (!trimmed) return
    const keywords = newCatKeywords
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean)
    setCategoryRules((prev) => [...prev, { name: trimmed, keywords }])
    setNewCatName('')
    setNewCatKeywords('')
  }

  const handleRemoveRule = (idx: number) => {
    setCategoryRules((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleTestRule = async (rulesOverride?: CategoryRule[]) => {
    if (!testText.trim()) return
    try {
      const res = await api.testCategoryRule(testText, rulesOverride || categoryRules, categoryMode)
      setTestResult(res)
    } catch {
      // ignore
    }
  }

  const handleResolveConflict = async (selectedCategories: string[]) => {
    const phrase = testText.trim()
    if (!phrase || selectedCategories.length === 0) return

    let updatedRules: CategoryRule[]
    if (selectedCategories.length === 1) {
      const target = selectedCategories[0]
      updatedRules = categoryRules.map((r) =>
        r.name === target
          ? {
              ...r,
              keywords: r.keywords.includes(phrase) ? r.keywords : [...r.keywords, phrase],
            }
          : r
      )
    } else {
      const combinedName = selectedCategories.join(' + ')
      const exists = categoryRules.some((r) => r.name === combinedName)
      if (exists) {
        updatedRules = categoryRules.map((r) =>
          r.name === combinedName
            ? {
                ...r,
                keywords: r.keywords.includes(phrase) ? r.keywords : [...r.keywords, phrase],
              }
            : r
        )
      } else {
        updatedRules = [{ name: combinedName, keywords: [phrase] }, ...categoryRules]
      }
    }
    setCategoryRules(updatedRules)
    await handleTestRule(updatedRules)
  }

  const handleFinish = async (goToUpload = false) => {
    setSaving(true)
    try {
      await onComplete(
        {
          ...initialPrefs,
          lang,
          companyName: companyName.trim() || 'ChurnGuard Workspace',
          currency,
          churnWindowDays,
          highRiskThreshold,
          vipClvPercentile,
          categoryMode,
          categoryRules,
          segmentLabels,
          setupCompleted: true,
        },
        goToUpload
      )
    } finally {
      setSaving(false)
    }
  }

  const stepsMeta = [
    { num: 1, label: t.setup.step1Label, icon: Building2 },
    { num: 2, label: t.setup.step2Label, icon: Sliders },
    { num: 3, label: t.setup.step3Label, icon: FolderTree },
    { num: 4, label: t.setup.step4Label, icon: Tags },
  ] as const

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header + Stepper */}
        <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-7 py-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 shadow-sm">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-indigo-300">
                  {t.setup.badge}
                </p>
                <h2 className="text-lg font-bold tracking-tight">{t.setup.title}</h2>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-indigo-200">
                {step} / 4
              </span>
              <button
                type="button"
                disabled={saving}
                aria-label={t.common.close}
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2">
            {stepsMeta.map((s) => {
              const Icon = s.icon
              const active = step === s.num
              const done = step > s.num
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => setStep(s.num)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold transition ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : done
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-white/5 text-slate-400 hover:bg-white/10'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Icon className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{s.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Step Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-7 py-6">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t.setup.defaultLangLabel}
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {SUPPORTED_LANGUAGES.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setLang(opt.code)
                        setCurrency(opt.defaultCurrency)
                      }}
                      className={`rounded-xl border-2 px-3 py-2.5 text-left transition ${
                        lang === opt.code
                          ? 'border-indigo-600 bg-indigo-50/70'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-slate-900">
                          {opt.nativeName}
                        </span>
                        {lang === opt.code && (
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">{opt.englishName}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    {t.setup.companyLabel}
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder={t.placeholders.companyName}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    {t.setup.currencyLabel}
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                  >
                    {SUPPORTED_CURRENCIES.map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (() => {
            const sectorPresets = [
              { id: 'grocery' as const, label: t.setup.sectorGrocery, days: 30, risk: 0.6, vipTop: 30 },
              { id: 'retail' as const, label: t.setup.sectorRetail, days: 60, risk: 0.65, vipTop: 40 },
              { id: 'apparel' as const, label: t.setup.sectorApparel, days: 90, risk: 0.65, vipTop: 30 },
              { id: 'b2b' as const, label: t.setup.sectorB2b, days: 150, risk: 0.7, vipTop: 20 },
            ]
            const activeSector = sectorPresets.find((s) => s.id === selectedSector) || null

            return (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{t.setup.step2Title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{t.setup.step2Sub}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSector) {
                        setChurnWindowDays(activeSector.days)
                        setHighRiskThreshold(activeSector.risk)
                        setVipClvPercentile(Number((1 - activeSector.vipTop / 100).toFixed(2)))
                      } else {
                        setChurnWindowDays(60)
                        setHighRiskThreshold(0.65)
                        setVipClvPercentile(0.6)
                      }
                    }}
                    className="shrink-0 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    {activeSector
                      ? tpl(t.setup.resetSectorDefaults, { sector: activeSector.label })
                      : t.setup.resetDefaults}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {sectorPresets.map((p) => {
                    const selected = selectedSector === p.id
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedSector(p.id)
                          setChurnWindowDays(p.days)
                          setHighRiskThreshold(p.risk)
                          setVipClvPercentile(Number((1 - p.vipTop / 100).toFixed(2)))
                        }}
                        className={`rounded-lg border p-2.5 text-left text-xs transition ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50 font-bold text-indigo-900 ring-1 ring-indigo-600/20'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <p className="font-semibold leading-snug">{p.label}</p>
                        <p className="mt-1 text-[10px] font-normal text-slate-500">
                          {p.days} {t.common.daysShort} · {Math.round(p.risk * 100)}% · {t.common.top} {p.vipTop}%
                        </p>
                      </button>
                    )
                  })}
                </div>

                <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div>
                    <div className="flex items-center justify-between gap-3 text-xs font-semibold">
                      <div>
                        <span className="text-slate-700">{t.setup.churnWindow}</span>
                        {activeSector && (
                          <span className="ml-2 text-[11px] font-normal text-indigo-600">
                            ({tpl(t.setup.sectorRecDays, { sector: activeSector.label, days: activeSector.days })})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={14}
                          max={365}
                          step={1}
                          value={churnWindowDays}
                          onChange={(e) => {
                            const v = Number(e.target.value)
                            if (!Number.isNaN(v)) setChurnWindowDays(Math.max(14, Math.min(365, Math.round(v))))
                          }}
                          className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-xs font-bold text-indigo-700 tabular-nums focus:border-indigo-500 focus:outline-none"
                        />
                        <span className="text-slate-500">{t.common.days}</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={365}
                      step={1}
                      value={churnWindowDays}
                      onChange={(e) => setChurnWindowDays(Number(e.target.value))}
                      className="mt-2 w-full accent-indigo-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-3 text-xs font-semibold">
                      <div>
                        <span className="text-slate-700">{t.setup.highRiskThreshold}</span>
                        {activeSector && (
                          <span className="ml-2 text-[11px] font-normal text-indigo-600">
                            ({tpl(t.setup.recPct, { pct: Math.round(activeSector.risk * 100) })})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-400">≥</span>
                        <input
                          type="number"
                          min={20}
                          max={95}
                          step={1}
                          value={Math.round(highRiskThreshold * 100)}
                          onChange={(e) => {
                            const v = Number(e.target.value)
                            if (!Number.isNaN(v)) setHighRiskThreshold(Math.max(20, Math.min(95, Math.round(v))) / 100)
                          }}
                          className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-xs font-bold text-rose-600 tabular-nums focus:border-rose-500 focus:outline-none"
                        />
                        <span className="text-slate-500">%</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={95}
                      step={1}
                      value={Math.round(highRiskThreshold * 100)}
                      onChange={(e) => setHighRiskThreshold(Number(e.target.value) / 100)}
                      className="mt-2 w-full accent-rose-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-3 text-xs font-semibold">
                      <div>
                        <span className="text-slate-700">{t.setup.vipTier}</span>
                        {activeSector && (
                          <span className="ml-2 text-[11px] font-normal text-indigo-600">
                            ({tpl(t.setup.recTopPct, { pct: activeSector.vipTop })})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-400">{t.common.top}</span>
                        <input
                          type="number"
                          min={5}
                          max={70}
                          step={1}
                          value={Math.round((1 - vipClvPercentile) * 100)}
                          onChange={(e) => {
                            const v = Number(e.target.value)
                            if (!Number.isNaN(v)) {
                              const clamped = Math.max(5, Math.min(70, Math.round(v)))
                              setVipClvPercentile(Number((1 - clamped / 100).toFixed(2)))
                            }
                          }}
                          className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-xs font-bold text-indigo-700 tabular-nums focus:border-indigo-500 focus:outline-none"
                        />
                        <span className="text-slate-500">%</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={70}
                      step={1}
                      value={Math.round((1 - vipClvPercentile) * 100)}
                      onChange={(e) => setVipClvPercentile(Number((1 - Number(e.target.value) / 100).toFixed(2)))}
                      className="mt-2 w-full accent-indigo-600"
                    />
                  </div>
                </div>
              </div>
            )
          })()}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{t.setup.step3Title}</h3>
                <p className="mt-0.5 text-xs text-slate-500">{t.setup.step3Sub}</p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  { id: 'column_or_rules' as CategoryMode, title: t.setup.modeHybrid, desc: t.setup.modeHybridDesc },
                  { id: 'column_only' as CategoryMode, title: t.setup.modeColumn, desc: t.setup.modeColumnDesc },
                  { id: 'rules_only' as CategoryMode, title: t.setup.modeRules, desc: t.setup.modeRulesDesc },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCategoryMode(m.id)}
                    className={`rounded-xl border p-3 text-left transition ${
                      categoryMode === m.id
                        ? 'border-indigo-600 bg-indigo-50/70'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{m.title}</p>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500">{m.desc}</p>
                  </button>
                ))}
              </div>

              {categoryMode !== 'column_only' && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div>
                    <p className="text-xs font-bold text-slate-800">{t.setup.defineCatsTitle}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{t.setup.defineCatsHint}</p>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder={t.placeholders.categoryName}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-4"
                    />
                    <input
                      type="text"
                      value={newCatKeywords}
                      onChange={(e) => setNewCatKeywords(e.target.value)}
                      placeholder={t.placeholders.categoryKeywords}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-6"
                    />
                    <button
                      type="button"
                      onClick={handleAddCategoryRule}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 sm:col-span-2"
                    >
                      <Plus className="h-3.5 w-3.5" /> {t.common.add}
                    </button>
                  </div>

                  {categoryRules.length === 0 ? (
                    <p className="text-[11px] text-slate-500">{t.setup.noRulesYet}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {categoryRules.map((r, idx) => (
                        <div
                          key={`${r.name}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900">{r.name}</span>
                            <span className="ml-2 text-slate-500">
                              ← {r.keywords.length ? r.keywords.join(', ') : r.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveRule(idx)}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {categoryRules.length > 0 && (
                    <div className="border-t border-slate-200 pt-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                        <FlaskConical className="h-3.5 w-3.5 text-indigo-600" />
                        {t.setup.liveTesterTitle}
                      </p>
                      <div className="mt-1.5 flex gap-2">
                        <input
                          type="text"
                          value={testText}
                          onChange={(e) => setTestText(e.target.value)}
                          placeholder={t.placeholders.testProduct}
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleTestRule()}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          {t.common.test}
                        </button>
                      </div>
                      {testResult && (
                        testResult.status === 'matched' ? (
                          <p className="mt-2 rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
                            ✓ {t.setup.matchedCategory}:{' '}
                            <span className="rounded bg-emerald-200/70 px-1.5 py-0.5">
                              {testResult.detected_category}
                            </span>
                            {testResult.matched_keyword && (
                              <span className="ml-1.5 font-normal text-emerald-700">
                                ({t.setup.keywordLabel}: &ldquo;{testResult.matched_keyword}&rdquo;)
                              </span>
                            )}
                          </p>
                        ) : testResult.status === 'ambiguous' ? (
                          <CategoryConflictResolver
                            inputText={testText.trim()}
                            matches={testResult.matches}
                            lang={lang}
                            canEdit={true}
                            onResolve={handleResolveConflict}
                          />
                        ) : (
                          <p className="mt-2 rounded-md bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800">
                            ⚠{' '}
                            {categoryMode === 'rules_only'
                              ? t.setup.unmatchedRulesOnly
                              : t.setup.unmatchedHybrid}
                          </p>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{t.setup.step4Title}</h3>
                <p className="mt-0.5 text-xs text-slate-500">{t.setup.step4Sub}</p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {RFM_KEYS.map((key) => {
                  const defaultLocalized = resolveSegmentLabel(key, undefined, lang)
                  return (
                    <div
                      key={key}
                      className="flex flex-col gap-1 rounded-lg border border-slate-100 bg-slate-50 p-2.5"
                    >
                      <span className="text-[11px] font-semibold leading-snug text-slate-600">
                        {defaultLocalized}
                      </span>
                      <input
                        type="text"
                        value={segmentLabels[key] ?? defaultLocalized}
                        onChange={(e) =>
                          setSegmentLabels((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                      />
                    </div>
                  )
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleFinish(true)}
                  className="flex flex-col items-start rounded-xl border-2 border-indigo-600 bg-indigo-50/70 p-4 text-left transition hover:bg-indigo-100/70 disabled:opacity-50"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                    <Database className="h-4 w-4 text-indigo-600" />
                    {t.setup.saveUploadTitle}
                  </span>
                  <span className="mt-1 text-[11px] text-indigo-800/80">
                    {t.setup.saveUploadDesc}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleFinish(false)}
                  className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <ArrowRight className="h-4 w-4 text-slate-600" />
                    {t.setup.saveDemoTitle}
                  </span>
                  <span className="mt-1 text-[11px] text-slate-500">
                    {t.setup.saveDemoDesc}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-7 py-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as any) : s))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.common.back}
            </button>
          ) : initialPrefs.setupCompleted ? (
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {t.common.cancel}
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => onComplete({ ...initialPrefs, setupCompleted: true }, false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {t.setup.skipBtn}
            </button>
          )}

          {step < 4 && (
            <button
              type="button"
              onClick={() => setStep((s) => (s < 4 ? ((s + 1) as any) : s))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              {t.common.continue}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
