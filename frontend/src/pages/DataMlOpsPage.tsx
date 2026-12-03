import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  Upload,
  Zap,
} from 'lucide-react'
import { api, fmtNumber, getActiveCurrencySymbol } from '../api/client'
import { Badge } from '../components/Badge'
import { ConfirmImpactConfig, ConfirmImpactModal } from '../components/ConfirmImpactModal'
import { Lang, tpl, translations } from '../i18n/translations'
import {
  localizeDriftRecommendation,
  localizeDriverReason,
  localizeFeatureName,
  localizeModelName,
  localizeQualityWarning,
} from '../i18n/engineLocalization'

interface DataMlOpsPageProps {
  lang: Lang
  isAdmin: boolean
  defaultChurnWindow?: number
  onDataUpdated: () => void
}

const MAPPING_FIELD_KEYS = [
  'customer_id',
  'invoice_date',
  'total_amount',
  'quantity',
  'unit_price',
  'invoice_id',
  'product_category',
  'country',
  'customer_name',
  'customer_email',
] as const

export const DataMlOpsPage: React.FC<DataMlOpsPageProps> = ({
  lang,
  isAdmin,
  defaultChurnWindow = 60,
  onDataUpdated,
}) => {
  const t = translations[lang]

  const [datasets, setDatasets] = useState<any[]>([])
  const [activeModel, setActiveModel] = useState<any>(null)
  const [churnWindow, setChurnWindow] = useState(defaultChurnWindow)
  const [retraining, setRetraining] = useState(false)

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [preview, setPreview] = useState<any>(null)
  const [mapping, setMapping] = useState<Record<string, string | null>>({})
  const [autoTrain, setAutoTrain] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [confirmModal, setConfirmModal] = useState<ConfirmImpactConfig | null>(null)
  const [uploadMsg, setUploadMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [sqlUrl, setSqlUrl] = useState('')
  const [sqlQuery, setSqlQuery] = useState('SELECT * FROM transactions LIMIT 50000')
  const [sqlLoading, setSqlLoading] = useState(false)

  const [predForm, setPredForm] = useState({
    recency_days: '72',
    frequency: '4',
    avg_order_value: '170',
    spend_trend_ratio: '0.45',
    return_rate: '0.15',
  })
  const [predLoading, setPredLoading] = useState(false)
  const [predError, setPredError] = useState<string | null>(null)
  const [predResult, setPredResult] = useState<any>(null)

  const loadState = () => {
    api.getDatasets().then(setDatasets).catch(() => {})
    api
      .getActiveModel()
      .then((m) => {
        setActiveModel(m)
        if (m?.churn_window_days) setChurnWindow(m.churn_window_days)
      })
      .catch(() => {})
  }

  useEffect(() => {
    loadState()
  }, [])

  const handleFilePick = async (file: File | null) => {
    setUploadMsg(null)
    if (!file) return
    setSelectedFile(file)
    try {
      const p = await api.previewFile(file)
      setPreview(p)
      setMapping(p.suggested_mapping || {})
    } catch (err: any) {
      setPreview(null)
      setUploadMsg({ type: 'err', text: err.message })
    }
  }

  const executeUploadSubmit = async () => {
    if (!selectedFile) return
    setUploading(true)
    setUploadMsg(null)
    try {
      const res = await api.uploadFile(selectedFile, mapping, autoTrain, churnWindow)
      setUploadMsg({
        type: 'ok',
        text: `"${res.name}" (${res.quality_report.valid_rows.toLocaleString()} ${t.common.rows}, ${t.common.health} ${res.quality_report.health_score}/100)${
          res.model_run?.best_model_name
            ? ` · ${res.model_run.best_model_name} (${(res.model_run.roc_auc * 100).toFixed(1)}%)`
            : ''
        }`,
      })
      setSelectedFile(null)
      setPreview(null)
      setConfirmModal(null)
      loadState()
      onDataUpdated()
    } catch (err: any) {
      setConfirmModal(null)
      setUploadMsg({ type: 'err', text: err.message })
    } finally {
      setUploading(false)
    }
  }

  const handleUploadSubmit = () => {
    if (!selectedFile) return
    setConfirmModal({
      title: t.dataMlops.confirmUploadTitle,
      impacts: [
        tpl(t.dataMlops.confirmUploadImpact1, { file: selectedFile.name }),
        autoTrain ? t.dataMlops.confirmUploadImpactAuto : t.dataMlops.confirmUploadImpactManual,
      ],
      onConfirm: executeUploadSubmit,
    })
  }

  const handleSqlImport = async (e: React.FormEvent) => {
    e.preventDefault()
    setSqlLoading(true)
    setUploadMsg(null)
    try {
      const res = await api.importSql({
        connection_url: sqlUrl,
        query: sqlQuery,
        dataset_name: 'SQL Database Import',
        auto_train: true,
      })
      setUploadMsg({
        type: 'ok',
        text: `SQL (${res.quality_report.valid_rows.toLocaleString()} ${t.common.rows}, ${t.common.health} ${res.quality_report.health_score}/100).`,
      })
      loadState()
      onDataUpdated()
    } catch (err: any) {
      setUploadMsg({ type: 'err', text: err.message })
    } finally {
      setSqlLoading(false)
    }
  }

  const executeRetrain = async () => {
    setRetraining(true)
    setUploadMsg(null)
    try {
      const run = await api.trainModels(churnWindow)
      setActiveModel(run)
      setConfirmModal(null)
      onDataUpdated()
    } catch (err: any) {
      setConfirmModal(null)
      setUploadMsg({ type: 'err', text: err.message })
    } finally {
      setRetraining(false)
    }
  }

  const activeDataset = datasets.find((d) => d.is_active) || datasets[0]
  const qr = activeDataset?.quality_report

  const handleRetrain = () => {
    const unchanged =
      activeModel &&
      activeDataset &&
      activeModel.dataset_id === activeDataset.id &&
      activeModel.churn_window_days === churnWindow

    const impacts: string[] = []
    if (unchanged) {
      impacts.push(
        tpl(t.dataMlops.confirmRetrainUnchanged, { name: activeDataset.name, days: churnWindow })
      )
    }
    impacts.push(tpl(t.dataMlops.confirmRetrainImpact1, { days: churnWindow }))
    impacts.push(t.dataMlops.confirmRetrainImpact2)
    impacts.push(t.dataMlops.confirmRetrainImpact3)

    setConfirmModal({
      title: t.dataMlops.confirmRetrainTitle,
      danger: Boolean(unchanged),
      impacts,
      confirmLabel: unchanged ? t.dataMlops.retrainAnywayBtn : t.dataMlops.confirmRetrainBtn,
      onConfirm: executeRetrain,
    })
  }

  const handleActivateDataset = (ds: any) => {
    setConfirmModal({
      title: t.dataMlops.switchDatasetTitle,
      impacts: [
        tpl(t.dataMlops.switchDatasetImpact1, {
          name: ds.name,
          rows: ds.row_count.toLocaleString(),
          from: ds.date_min,
          to: ds.date_max,
        }),
        t.dataMlops.switchDatasetImpact2,
      ],
      onConfirm: async () => {
        setRetraining(true)
        try {
          const res = await api.activateDataset(ds.id)
          setConfirmModal(null)
          setUploadMsg({
            type: 'ok',
            text: `"${res.name}" · ${res.best_model_name} (${(res.roc_auc * 100).toFixed(1)}%)`,
          })
          loadState()
          onDataUpdated()
        } catch (err: any) {
          setConfirmModal(null)
          setUploadMsg({ type: 'err', text: err.message })
        } finally {
          setRetraining(false)
        }
      },
    })
  }

  const handlePredict = async () => {
    setPredError(null)
    const parseVal = (s: string) => Number(s.replace(',', '.').trim())
    const recency = parseVal(predForm.recency_days)
    const frequency = parseVal(predForm.frequency)
    const aovRaw = parseVal(predForm.avg_order_value)
    const aov = Number.isNaN(aovRaw) || aovRaw <= 0 ? 170 : aovRaw
    const spendTrend = parseVal(predForm.spend_trend_ratio)
    const returnRate = parseVal(predForm.return_rate)

    if (predForm.recency_days.trim() === '' || Number.isNaN(recency) || recency < 0) {
      setPredResult(null)
      setPredError(t.dataMlops.errRecency)
      return
    }
    if (predForm.frequency.trim() === '' || Number.isNaN(frequency) || frequency < 1) {
      setPredResult(null)
      setPredError(t.dataMlops.errFrequency)
      return
    }
    if (predForm.spend_trend_ratio.trim() === '' || Number.isNaN(spendTrend) || spendTrend < 0 || spendTrend > 4) {
      setPredResult(null)
      setPredError(t.dataMlops.errSpendTrend)
      return
    }
    if (predForm.return_rate.trim() === '' || Number.isNaN(returnRate) || returnRate < 0 || returnRate > 1) {
      setPredResult(null)
      setPredError(t.dataMlops.errReturnRate)
      return
    }

    setPredLoading(true)
    try {
      const res = await api.predictSingle({
        recency_days: recency,
        frequency: Math.round(frequency),
        monetary_total: Math.round(frequency) * aov,
        avg_order_value: aov,
        tenure_days: Math.max(recency + 30, 180),
        avg_days_between_orders: 45,
        spend_trend_ratio: spendTrend,
        freq_trend_ratio: Math.min(4, Math.max(0, spendTrend)),
        category_diversity: 2,
        return_rate: returnRate,
      })
      setPredResult(res)
    } catch (err: any) {
      setPredResult(null)
      setPredError(err.message)
    } finally {
      setPredLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">{t.dataMlops.title}</h2>
        <p className="mt-1 text-sm text-slate-500">{t.dataMlops.subtitle}</p>
      </div>

      {!isAdmin && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-600" />
          <span>{t.dataMlops.employeeNotice}</span>
        </div>
      )}

      {uploadMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            uploadMsg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {uploadMsg.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{uploadMsg.text}</span>
        </div>
      )}

      {isAdmin && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs xl:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
                  {t.dataMlops.uploadTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{t.dataMlops.uploadSub}</p>
              </div>
              <div className="flex flex-wrap gap-1">
                {['.XLSX', '.CSV', '.TSV', '.JSON', '.PARQUET'].map((ext) => (
                  <Badge key={ext} variant="indigo">
                    {ext}
                  </Badge>
                ))}
              </div>
            </div>

            <label
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragEnter={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDragging(false)
                const f = e.dataTransfer.files?.[0] || null
                handleFilePick(f)
              }}
              className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-50/70'
                  : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30'
              }`}
            >
              <Upload className="h-7 w-7 text-indigo-500" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                {isDragging ? t.dataMlops.dropzoneActive : selectedFile ? selectedFile.name : t.dataMlops.dropzone}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t.dataMlops.dropzoneHint}</p>
              <input
                type="file"
                accept=".csv,.tsv,.xlsx,.xls,.json,.jsonl,.parquet"
                className="hidden"
                onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
              />
            </label>

            {preview && (
              <div className="mt-5 space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                      {t.dataMlops.mappingTitle}
                    </h4>
                    <p className="text-xs text-indigo-700">
                      {t.dataMlops.mappingSub} ({preview.row_count.toLocaleString()} {t.common.rows} ·{' '}
                      {preview.source_type.toUpperCase()})
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {MAPPING_FIELD_KEYS.map((key) => (
                    <div key={key}>
                      <label className="text-[11px] font-semibold text-slate-700">
                        {t.dataMlops.mapFields[key]}
                      </label>
                      <select
                        value={mapping[key] || ''}
                        onChange={(e) =>
                          setMapping((prev) => ({ ...prev, [key]: e.target.value || null }))
                        }
                        className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">{t.common.none}</option>
                        {preview.columns.map((col: string) => (
                          <option key={col} value={col}>
                            {col}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={autoTrain}
                      onChange={(e) => setAutoTrain(e.target.checked)}
                      className="rounded accent-indigo-600"
                    />
                    {t.dataMlops.autoTrain}
                  </label>
                  <button
                    onClick={handleUploadSubmit}
                    disabled={uploading}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {uploading ? t.dataMlops.uploading : t.dataMlops.ingestBtn}
                  </button>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSqlImport}
            className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs xl:col-span-5"
          >
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Database className="h-4 w-4 text-indigo-600" />
                {t.dataMlops.sqlTitle}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">{t.dataMlops.sqlSub}</p>
              <div className="mt-4 space-y-3">
                <input
                  type="text"
                  value={sqlUrl}
                  onChange={(e) => setSqlUrl(e.target.value)}
                  placeholder={t.dataMlops.sqlUrlPlaceholder}
                  title={t.dataMlops.sqlUrlPlaceholder}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-[11px] focus:border-indigo-500 focus:outline-none"
                />
                <textarea
                  rows={3}
                  value={sqlQuery}
                  onChange={(e) => setSqlQuery(e.target.value)}
                  placeholder={t.dataMlops.sqlQueryPlaceholder}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-[11px] focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="pt-4">
              <button
                type="submit"
                disabled={sqlLoading}
                className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                <Database className="h-3.5 w-3.5" />
                {sqlLoading ? t.common.importing : t.dataMlops.sqlImportBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {qr && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">{t.dataMlops.healthTitle}</h3>
            <Badge variant={qr.health_score >= 85 ? 'success' : 'warning'}>
              {qr.health_score}/100
            </Badge>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs lg:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3">
              <span className="text-slate-500">{t.dataMlops.validRows}</span>
              <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                {fmtNumber(qr.valid_rows ?? 0, lang)} / {fmtNumber(qr.raw_rows ?? 0, lang)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <span className="text-slate-500">{t.dataMlops.dateRange}</span>
              <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                {qr.date_min} → {qr.date_max}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <span className="text-slate-500">{t.dataMlops.duplicates}</span>
              <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                {fmtNumber(qr.duplicate_rows_removed ?? 0, lang)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <span className="text-slate-500">{t.dataMlops.returns}</span>
              <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                {fmtNumber(qr.return_rows_detected ?? 0, lang)} ({qr.return_rate_pct}%)
              </p>
            </div>
          </div>
          {qr.warnings?.length > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
              {qr.warnings.map((w: any, idx: number) => (
                <p
                  key={idx}
                  className="rounded-md bg-amber-50/80 px-3 py-2 text-[11px] text-amber-800"
                >
                  • {localizeQualityWarning(w, qr, lang)}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {activeModel && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Cpu className="h-4 w-4 text-indigo-600" />
                {t.dataMlops.benchmarkTitle}
              </h3>
              <p className="text-xs text-slate-500">{t.dataMlops.benchmarkSub}</p>
            </div>
            {isAdmin && (
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  {t.dataMlops.churnWindowLabel}:
                  <input
                    type="number"
                    min={14}
                    max={365}
                    value={churnWindow}
                    onChange={(e) => setChurnWindow(Number(e.target.value))}
                    className="w-16 rounded-md border border-slate-200 px-2 py-1 text-center text-xs font-bold tabular-nums"
                  />
                </label>
                <button
                  onClick={handleRetrain}
                  disabled={retraining}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} />
                  {t.dataMlops.retrainBtn}
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-[11px] leading-relaxed text-slate-600">
            <strong className="text-slate-800">{t.dataMlops.retrainInfoTitle}</strong>{' '}
            {t.dataMlops.retrainInfoBody}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">{t.dataMlops.colModel}</th>
                  <th className="px-4 py-2.5 text-right">{t.dataMlops.colCvAcc}</th>
                  <th className="px-4 py-2.5 text-right">{t.dataMlops.colTestAcc}</th>
                  <th className="px-4 py-2.5 text-right">{t.dataMlops.colPrAuc}</th>
                  <th className="px-4 py-2.5 text-right">{t.dataMlops.colF1}</th>
                  <th className="px-4 py-2.5 text-right">{t.dataMlops.colPrecision}</th>
                  <th className="px-4 py-2.5 text-right">{t.dataMlops.colRecall}</th>
                  <th className="px-4 py-2.5 text-right">{t.dataMlops.colBrier}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {activeModel.model_comparison?.map((m: any) => {
                  const isWinner = m.model_name === activeModel.best_model_name
                  return (
                    <tr key={m.model_name} className={isWinner ? 'bg-indigo-50/40 font-semibold' : ''}>
                      <td className="px-4 py-3 text-slate-900">
                        {localizeModelName(m.model_name, lang)}{' '}
                        {isWinner && (
                          <Badge variant="indigo" className="ml-1.5">
                            {t.dataMlops.activeWinner}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">{(m.cv_roc_auc * 100).toFixed(1)}%</td>
                      <td className="px-4 py-3 text-right font-bold text-indigo-700">
                        {(m.roc_auc * 100).toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-right">{(m.pr_auc * 100).toFixed(1)}%</td>
                      <td className="px-4 py-3 text-right">{(m.f1_score * 100).toFixed(1)}%</td>
                      <td className="px-4 py-3 text-right">{(m.precision * 100).toFixed(1)}%</td>
                      <td className="px-4 py-3 text-right">{(m.recall * 100).toFixed(1)}%</td>
                      <td className="px-4 py-3 text-right">{m.brier_score.toFixed(3)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeModel && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs xl:col-span-5">
            <h3 className="text-sm font-bold text-slate-900">{t.dataMlops.importanceTitle}</h3>
            <div className="mt-4 space-y-3">
              {activeModel.feature_importance?.slice(0, 8).map((f: any) => (
                <div key={f.feature}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700">
                      {localizeFeatureName(f.feature, lang, f.label_en)}
                    </span>
                    <span className="shrink-0 font-bold text-slate-900 tabular-nums">
                      {(f.importance * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${Math.max(4, f.importance * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">{t.dataMlops.driftTitle}</h3>
              <Badge
                variant={
                  activeModel.drift_report?.overall_status === 'stable'
                    ? 'success'
                    : activeModel.drift_report?.overall_status === 'moderate'
                      ? 'warning'
                      : 'danger'
                }
              >
                {t.dataMlops.maxShift}: {Number(activeModel.drift_report?.max_psi ?? 0).toFixed(2)}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{t.dataMlops.driftSub}</p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {activeModel.drift_report?.features?.slice(0, 6).map((d: any) => {
                const statusText =
                  d.status === 'stable'
                    ? t.dataMlops.driftStable
                    : d.status === 'moderate'
                      ? t.dataMlops.driftModerate
                      : t.dataMlops.driftHigh
                return (
                  <div key={d.feature} className="rounded-lg bg-slate-50 px-3 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-700">
                        {localizeFeatureName(d.feature, lang, d.label_en)}
                      </span>
                      <Badge
                        variant={
                          d.status === 'stable'
                            ? 'success'
                            : d.status === 'moderate'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {statusText}
                      </Badge>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                      <span>
                        {t.dataMlops.scoreLabel}: <strong>{Number(d.psi).toFixed(2)}</strong>
                      </span>
                      {d.status !== 'stable' && (
                        <span>
                          {t.dataMlops.trainAvg}: {d.train_mean} → {t.dataMlops.liveAvg}: {d.current_mean}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {activeModel.drift_report && (
              <div
                className={`mt-3 rounded-lg border p-3 text-xs ${
                  activeModel.drift_report.overall_status === 'stable'
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-amber-200 bg-amber-50/80 text-amber-950'
                }`}
              >
                <p className="font-bold">{t.dataMlops.recommendedActionTitle}</p>
                <p className="mt-1 text-[11px] leading-relaxed">
                  {localizeDriftRecommendation(activeModel.drift_report, lang)}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {activeModel && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs xl:col-span-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Zap className="h-4 w-4 text-amber-500" />
              {t.dataMlops.livePredictTitle}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{t.dataMlops.livePredictSub}</p>

            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="flex flex-col justify-end">
                <label className="font-medium text-slate-600">{t.dataMlops.predRecency}</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={predForm.recency_days}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^0-9.-]/g, '')
                    setPredForm({ ...predForm, recency_days: v })
                  }}
                  placeholder="72"
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 tabular-nums focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="flex flex-col justify-end">
                <label className="font-medium text-slate-600">{t.dataMlops.predFrequency}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={predForm.frequency}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^0-9-]/g, '')
                    setPredForm({ ...predForm, frequency: v })
                  }}
                  placeholder="4"
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 tabular-nums focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="flex flex-col justify-between">
                <div>
                  <label className="font-medium text-slate-600">{t.dataMlops.predSpendTrend}</label>
                  <p className="mt-0.5 text-[10px] text-slate-400">{t.dataMlops.predSpendHint}</p>
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  value={predForm.spend_trend_ratio}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^0-9.,-]/g, '')
                    setPredForm({ ...predForm, spend_trend_ratio: v })
                  }}
                  placeholder="1.0"
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 tabular-nums focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="flex flex-col justify-between">
                <div>
                  <label className="font-medium text-slate-600">{t.dataMlops.predReturnRate}</label>
                  <p className="mt-0.5 text-[10px] text-slate-400">{t.dataMlops.predReturnHint}</p>
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  value={predForm.return_rate}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^0-9.,-]/g, '')
                    setPredForm({ ...predForm, return_rate: v })
                  }}
                  placeholder="0.15"
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 tabular-nums focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-medium text-slate-600">{t.dataMlops.predAvgOrder}</label>
                <div className="relative mt-1">
                  <span className="pointer-events-none absolute left-2.5 top-1.5 text-xs font-bold text-slate-400">
                    {getActiveCurrencySymbol()}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={predForm.avg_order_value}
                    onChange={(e) => {
                      const v = e.target.value.replace(/[^0-9.,-]/g, '')
                      setPredForm({ ...predForm, avg_order_value: v })
                    }}
                    placeholder="170"
                    className="w-full rounded-md border border-slate-200 py-1.5 pl-7 pr-2.5 tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {predError && (
              <p className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
                {predError}
              </p>
            )}

            <button
              onClick={handlePredict}
              disabled={predLoading}
              className="mt-3 w-full rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {predLoading ? t.dataMlops.predicting : t.dataMlops.runPredict}
            </button>

            {predResult && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">{t.dataMlops.predictedRisk}</span>
                  <Badge
                    variant={
                      predResult.risk_tier === 'High'
                        ? 'danger'
                        : predResult.risk_tier === 'Medium'
                          ? 'warning'
                          : 'success'
                    }
                  >
                    {(predResult.churn_probability * 100).toFixed(1)}% (
                    {predResult.risk_tier === 'High'
                      ? t.common.high
                      : predResult.risk_tier === 'Medium'
                        ? t.common.medium
                        : t.common.low}
                    )
                  </Badge>
                </div>
                <div className="mt-2 space-y-1 text-[11px] text-slate-600">
                  {predResult.top_drivers?.slice(0, 2).map((d: any) => (
                    <p key={d.feature}>• {localizeDriverReason(d, lang)}</p>
                  ))}
                </div>
              </div>
            )}
          </div>

          {datasets.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs xl:col-span-7">
              <h3 className="text-sm font-bold text-slate-900">{t.dataMlops.datasetHistory}</h3>
              <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
                {datasets.map((ds) => (
                  <div
                    key={ds.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{ds.name}</span>
                        <Badge variant={ds.is_active ? 'indigo' : 'slate'}>
                          {ds.is_active ? t.common.active : ds.source_type.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {fmtNumber(ds.row_count, lang)} {t.common.rows} ·{' '}
                        {fmtNumber(ds.customer_count, lang)} {t.common.customers} ·{' '}
                        {ds.date_min} → {ds.date_max} · {t.common.health}: {ds.health_score}/100
                      </p>
                    </div>
                    {isAdmin && !ds.is_active && (
                      <button
                        type="button"
                        onClick={() => handleActivateDataset(ds)}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        {t.common.activate}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!activeModel && datasets.length > 0 && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">{t.dataMlops.datasetHistory}</h3>
          <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {datasets.map((ds) => (
              <div
                key={ds.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">{ds.name}</span>
                    <Badge variant={ds.is_active ? 'indigo' : 'slate'}>
                      {ds.is_active ? t.common.active : ds.source_type.toUpperCase()}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {fmtNumber(ds.row_count, lang)} {t.common.rows} ·{' '}
                    {fmtNumber(ds.customer_count, lang)} {t.common.customers} ·{' '}
                    {ds.date_min} → {ds.date_max} · {t.common.health}: {ds.health_score}/100
                  </p>
                </div>
                {isAdmin && !ds.is_active && (
                  <button
                    type="button"
                    onClick={() => handleActivateDataset(ds)}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    {t.common.activate}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmImpactModal
        config={confirmModal}
        lang={lang}
        busy={uploading || retraining}
        onClose={() => setConfirmModal(null)}
      />
    </div>
  )
}
