import { isValidLang, Lang, SUPPORTED_LANGUAGES } from '../i18n/translations'
import { localizeDefaultSegmentName } from '../i18n/engineLocalization'

const API_BASE = '/api/v1'
const TOKEN_KEY = 'churnguard_jwt_token_v1'
const UI_LANG_KEY = 'churnguard_ui_lang_v1'

export function getStoredUiLang(): Lang | null {
  try {
    const val = localStorage.getItem(UI_LANG_KEY)
    return isValidLang(val) ? val : null
  } catch {
    return null
  }
}

export function setStoredUiLang(lang: Lang) {
  try {
    localStorage.setItem(UI_LANG_KEY, lang)
  } catch {
    // ignore storage error
  }
}

let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setAuthToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token)
    } else {
      localStorage.removeItem(TOKEN_KEY)
    }
  } catch {
    // ignore storage error
  }
}

export interface AuthUser {
  id: number
  email: string
  full_name: string
  role: 'admin' | 'analyst'
  preferred_language: Lang | null
  is_active: boolean
  created_at?: string | null
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken()
  const headers = new Headers(options?.headers || {})
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/demo-login')) {
    setAuthToken(null)
    if (unauthorizedHandler) unauthorizedHandler()
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const err = await res.json()
      if (err.detail) detail = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail)
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

export interface RiskDriver {
  feature: string
  label_en: string
  label_tr: string
  value: number
  impact_pct: number
  direction: 'increases_risk' | 'reduces_risk'
  reason_en: string
  reason_tr: string
}

export interface RecommendedAction {
  quadrant: string
  suggested_discount_pct: number
  channel: string
  title_en: string
  title_tr: string
  message_en: string
  message_tr: string
  source: string
}

export interface CustomerRecord {
  id: number
  customer_id: string
  customer_name: string
  customer_email: string
  country: string
  favorite_category: string
  churn_probability: number
  risk_tier: 'High' | 'Medium' | 'Low'
  rfm_segment: string
  priority_quadrant: 'vip_rescue' | 'automated_winback' | 'loyalty_reward' | 'low_priority'
  recency_days: number
  frequency: number
  monetary_total: number
  avg_order_value: number
  predicted_clv: number
  return_rate: number
  spend_trend_ratio: number
  tenure_days: number
  risk_drivers: RiskDriver[]
  recommended_action: RecommendedAction
  last_purchase_date: string | null
  recent_transactions?: Array<{
    invoice_id: string
    invoice_date: string
    product_category: string
    quantity: number
    total_amount: number
    line_item_count?: number
    is_return: boolean
  }>
}

export interface DashboardOverview {
  kpis: {
    total_customers: number
    high_risk_count: number
    medium_risk_count: number
    low_risk_count: number
    vip_rescue_count: number
    avg_churn_risk: number
    total_predicted_clv: number
    revenue_at_risk: number
    high_risk_revenue: number
    model_roc_auc: number
    model_name: string
    data_health_score: number
    drift_status: 'stable' | 'moderate' | 'significant'
  }
  active_dataset: {
    id: number
    name: string
    source_type: string
    row_count: number
    customer_count: number
    date_min: string
    date_max: string
    health_score: number
    quality_report: Record<string, any>
  } | null
  risk_distribution: Array<{ range: string; count: number; revenue: number }>
  rfm_segments: Array<{
    segment: string
    count: number
    avg_risk: number
    total_clv: number
    revenue_at_risk: number
  }>
  priority_matrix: {
    high_risk_threshold_pct?: number
    clv_cutoff?: number
    summary: Array<{ quadrant: string; count: number; revenue_at_risk: number }>
    points: Array<{
      customer_id: string
      customer_name: string
      churn_probability: number
      predicted_clv: number
      priority_quadrant: string
      rfm_segment: string
    }>
  }
  category_risk: Array<{
    category: string
    customers: number
    avg_risk_pct: number
    revenue_at_risk: number
  }>
  cohort_retention: Array<{
    cohort: string
    size: number
    retention: Array<number | null>
  }>
}

export type OfferTone = 'balanced' | 'concierge' | 'urgency' | 'value_add'

export const api = {
  getOverview: () => request<DashboardOverview>('/dashboard/overview'),

  getCustomers: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v))
    })
    return request<{ items: CustomerRecord[]; total: number; page: number; page_size: number }>(
      `/customers?${qs.toString()}`
    )
  },

  getCustomerDetail: (customerId: string) =>
    request<CustomerRecord>(`/customers/${encodeURIComponent(customerId)}`),

  generateCustomerOffer: (
    customerId: string,
    language: Lang,
    maxDiscount = 25,
    tone: OfferTone = 'balanced'
  ) =>
    request<RecommendedAction>(`/customers/${encodeURIComponent(customerId)}/offer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language, max_discount_pct: maxDiscount, use_llm: false, tone }),
    }),

  exportCustomersUrl: (format: 'xlsx' | 'csv', params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams({ format })
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v))
    })
    return `${API_BASE}/customers/export?${qs.toString()}`
  },

  downloadCustomersExport: async (
    format: 'xlsx' | 'csv',
    params: Record<string, string | number | undefined>
  ) => {
    const qs = new URLSearchParams({ format })
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v))
    })
    const token = getAuthToken()
    const res = await fetch(`${API_BASE}/customers/export?${qs.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) throw new Error(`Export failed (${res.status})`)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = format === 'xlsx' ? 'churnguard_action_list.xlsx' : 'churnguard_action_list.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },

  // Auth & RBAC
  getAuthConfig: () =>
    request<{
      needs_initial_setup: boolean
      demo_mode: boolean
      default_language: Lang
      company_name: string
      roles: string[]
    }>('/auth/config'),

  bootstrapAdmin: (payload: {
    full_name: string
    email: string
    password: string
    default_language: Lang
  }) =>
    request<{ access_token: string; token_type: string; user: AuthUser }>('/auth/bootstrap-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string) =>
    request<{ access_token: string; token_type: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),

  demoLogin: (role: 'admin' | 'analyst') =>
    request<{ access_token: string; token_type: string; user: AuthUser }>('/auth/demo-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    }),

  getMe: () => request<AuthUser>('/auth/me'),

  updateMyPreferences: (preferred_language: Lang) =>
    request<AuthUser>('/auth/me/preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferred_language }),
    }),

  changeMyPassword: (current_password: string, new_password: string) =>
    request<{ updated: boolean }>('/auth/me/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current_password, new_password }),
    }),

  listUsers: () => request<AuthUser[]>('/auth/users'),

  createUser: (payload: {
    email: string
    full_name: string
    password: string
    role: 'admin' | 'analyst'
  }) =>
    request<AuthUser>('/auth/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateUser: (id: number, payload: { role?: 'admin' | 'analyst'; is_active?: boolean }) =>
    request<AuthUser>(`/auth/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteUser: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/auth/users/${id}`, { method: 'DELETE' }),

  simulateRoi: (payload: Record<string, any>) =>
    request<any>('/retention/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getCampaigns: () => request<any[]>('/retention/campaigns'),

  createCampaign: (payload: Record<string, any>) =>
    request<any>('/retention/campaigns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateCampaignStatus: (id: number, status: 'draft' | 'active' | 'completed') =>
    request<any>(`/retention/campaigns/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),

  deleteCampaign: (id: number) =>
    request<any>(`/retention/campaigns/${id}`, { method: 'DELETE' }),

  getDatasets: () => request<any[]>('/data/datasets'),

  activateDataset: (datasetId: number) =>
    request<any>(`/data/datasets/${datasetId}/activate`, { method: 'POST' }),

  previewFile: async (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<any>('/data/preview', { method: 'POST', body: fd })
  },

  uploadFile: async (
    file: File,
    mapping: Record<string, string | null>,
    autoTrain: boolean,
    churnWindowDays = 60
  ) => {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('dataset_name', file.name)
    fd.append('mapping_json', JSON.stringify(mapping))
    fd.append('auto_train', String(autoTrain))
    fd.append('churn_window_days', String(churnWindowDays))
    return request<any>('/data/upload', { method: 'POST', body: fd })
  },

  importSql: (payload: Record<string, any>) =>
    request<any>('/data/import-sql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getActiveModel: () => request<any>('/ml/active'),
  getModelRuns: () => request<any[]>('/ml/runs'),
  trainModels: (churnWindowDays: number, datasetId?: number) =>
    request<any>('/ml/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ churn_window_days: churnWindowDays, dataset_id: datasetId ?? null }),
    }),

  predictSingle: (payload: Record<string, any>) =>
    request<any>('/ml/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getSmtpConfig: () => request<any>('/reports/smtp-config'),
  updateSmtpConfig: (payload: Record<string, any>) =>
    request<any>('/reports/smtp-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  testSmtpConnection: (payload?: Record<string, any>) =>
    request<{ ok: boolean; code?: string; message: string }>('/reports/smtp-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    }),

  previewEmailReport: (params: {
    language: Lang
    report_type: 'executive_summary' | 'high_risk_alert'
    custom_note?: string
  }) => {
    const qs = new URLSearchParams({
      language: params.language,
      report_type: params.report_type,
      include_top_n: '8',
    })
    if (params.custom_note) qs.set('custom_note', params.custom_note)
    return request<{ subject: string; html: string; summary: any }>(`/reports/preview?${qs.toString()}`)
  },

  sendEmailReport: (payload: Record<string, any>) =>
    request<any>('/reports/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getEmailLogs: () => request<any[]>('/reports/logs'),

  getWorkspaceSettings: () => request<WorkspaceSettingsResponse>('/workspace/settings'),

  updateWorkspaceSettings: (
    payload: {
      company_name: string
      default_language: Lang
      currency: CurrencyCode
      setup_completed: boolean
      churn_window_days?: number
      high_risk_threshold?: number
      vip_clv_percentile?: number
      category_mode?: CategoryMode
      category_rules?: CategoryRule[]
      segment_labels?: Record<string, string>
      quadrant_labels?: Record<string, string>
    },
    retrainIfRulesChanged = false
  ) =>
    request<WorkspaceSettingsResponse>(
      `/workspace/settings?retrain_if_rules_changed=${retrainIfRulesChanged}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),

  updateDemoMode: (payload: { demo_mode_enabled?: boolean; demo_banner_dismissed?: boolean }) =>
    request<WorkspaceSettingsResponse>('/workspace/demo-mode', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  resetWorkspaceLabels: (preset: Lang) =>
    request<WorkspaceSettingsResponse>(`/workspace/reset-labels?preset=${preset}`, {
      method: 'POST',
    }),

  testCategoryRule: (product_text: string, rules?: CategoryRule[], category_mode?: CategoryMode) =>
    request<{
      input: string
      status: 'matched' | 'unmatched' | 'ambiguous'
      detected_category: string | null
      matched_by_rule: boolean
      matched_keyword: string | null
      matches: Array<{ category: string; matched_keywords: string[] }>
      category_mode: CategoryMode
    }>('/workspace/test-category', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_text, rules, category_mode }),
    }),
}

export type CurrencyCode = 'USD' | 'TRY' | 'EUR' | 'GBP' | 'RUB' | 'AED' | 'SAR' | 'CNY' | 'JPY'
export const SUPPORTED_CURRENCIES: Array<{
  code: CurrencyCode
  symbol: string
  locale: string
  label: string
}> = [
  { code: 'USD', symbol: '$', locale: 'en-US', label: 'USD ($) — US Dollar' },
  { code: 'EUR', symbol: '€', locale: 'de-DE', label: 'EUR (€) — Euro' },
  { code: 'TRY', symbol: '₺', locale: 'tr-TR', label: 'TRY (₺) — Türk Lirası' },
  { code: 'GBP', symbol: '£', locale: 'en-GB', label: 'GBP (£) — British Pound' },
  { code: 'RUB', symbol: '₽', locale: 'ru-RU', label: 'RUB (₽) — Российский рубль' },
  { code: 'AED', symbol: 'د.إ', locale: 'ar-AE', label: 'AED (د.إ) — درهم إماراتي' },
  { code: 'SAR', symbol: '﷼', locale: 'ar-SA', label: 'SAR (﷼) — ريال سعودي' },
  { code: 'CNY', symbol: '¥', locale: 'zh-CN', label: 'CNY (¥) — 人民币' },
  { code: 'JPY', symbol: '¥', locale: 'ja-JP', label: 'JPY (¥) — 日本円' },
]
export function isValidCurrency(val: unknown): val is CurrencyCode {
  return typeof val === 'string' && SUPPORTED_CURRENCIES.some((c) => c.code === val)
}
export type CategoryMode = 'column_only' | 'rules_only' | 'column_or_rules'

export interface CategoryRule {
  name: string
  keywords: string[]
}

export interface WorkspaceSettingsResponse {
  company_name: string
  default_language: Lang
  currency: CurrencyCode
  setup_completed: boolean
  churn_window_days: number
  high_risk_threshold: number
  vip_clv_percentile: number
  category_mode: CategoryMode
  category_rules: CategoryRule[]
  demo_mode_enabled: boolean
  demo_banner_dismissed: boolean
  segment_labels: Record<string, string>
  quadrant_labels: Record<string, string>
  retrained?: boolean
  presets?: {
    en: { segment_labels: Record<string, string>; quadrant_labels: Record<string, string> }
    tr: { segment_labels: Record<string, string>; quadrant_labels: Record<string, string> }
  }
  updated_at?: string | null
}

export interface WorkspacePreferences {
  lang: Lang
  companyName: string
  currency: CurrencyCode
  setupCompleted: boolean
  churnWindowDays: number
  highRiskThreshold: number
  vipClvPercentile: number
  categoryMode: CategoryMode
  categoryRules: CategoryRule[]
  demoModeEnabled: boolean
  demoBannerDismissed: boolean
  segmentLabels: Record<string, string>
  quadrantLabels: Record<string, string>
}

export const DEFAULT_SEGMENT_LABELS: Record<string, string> = {
  Champions: 'Champions',
  'Loyal Customers': 'Loyal Customers',
  'Potential Loyalists': 'Potential Loyalists',
  'Cant Lose Them': "Can't Lose Them",
  'At Risk': 'At Risk',
  'Need Attention': 'Need Attention',
  Hibernating: 'Hibernating',
}

export const DEFAULT_QUADRANT_LABELS: Record<string, string> = {
  vip_rescue: 'VIP Rescue',
  automated_winback: 'Automated Win-Back',
  loyalty_reward: 'Loyalty Perks',
  low_priority: 'Organic Nurture',
}

const PREFS_KEY = 'churnguard_workspace_prefs_v1'

let activeCurrency: CurrencyCode = 'USD'
let activeLocaleLang: Lang = 'en'

export function setDisplayCurrency(code: CurrencyCode) {
  activeCurrency = code
}

export function setDisplayLocale(lang: Lang) {
  activeLocaleLang = lang
}

export function getActiveCurrencySymbol(): string {
  return SUPPORTED_CURRENCIES.find((c) => c.code === activeCurrency)?.symbol || '$'
}

export function resolveSegmentLabel(
  key: string,
  labels?: Record<string, string>,
  lang?: Lang
): string {
  const custom = labels?.[key]
  const enDefault = DEFAULT_SEGMENT_LABELS[key] || key
  if (custom && custom !== enDefault && custom !== key) return custom
  if (lang) return localizeDefaultSegmentName(key, lang)
  return custom || enDefault
}

export function resolveQuadrantLabel(
  key: string,
  labels?: Record<string, string>,
  fallback?: string
): string {
  const custom = labels?.[key]
  const enDefault = DEFAULT_QUADRANT_LABELS[key] || key
  if (custom && custom !== enDefault && custom !== key) return custom
  return fallback || custom || enDefault
}

export function loadWorkspacePreferences(): WorkspacePreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      const prefs: WorkspacePreferences = {
        lang: isValidLang(parsed.lang) ? parsed.lang : 'en',
        companyName:
          typeof parsed.companyName === 'string' && parsed.companyName.trim()
            ? parsed.companyName
            : 'ChurnGuard Workspace',
        currency: isValidCurrency(parsed.currency) ? parsed.currency : 'USD',
        setupCompleted: Boolean(parsed.setupCompleted),
        churnWindowDays: Number(parsed.churnWindowDays) || 60,
        highRiskThreshold: Number(parsed.highRiskThreshold) || 0.65,
        vipClvPercentile: Number(parsed.vipClvPercentile) || 0.6,
        categoryMode: ['column_only', 'rules_only', 'column_or_rules'].includes(parsed.categoryMode)
          ? parsed.categoryMode
          : 'column_or_rules',
        categoryRules: Array.isArray(parsed.categoryRules) ? parsed.categoryRules : [],
        demoModeEnabled: parsed.demoModeEnabled !== undefined ? Boolean(parsed.demoModeEnabled) : true,
        demoBannerDismissed: Boolean(parsed.demoBannerDismissed),
        segmentLabels: { ...DEFAULT_SEGMENT_LABELS, ...(parsed.segmentLabels || {}) },
        quadrantLabels: { ...DEFAULT_QUADRANT_LABELS, ...(parsed.quadrantLabels || {}) },
      }
      activeCurrency = prefs.currency
      return prefs
    }
  } catch {
    // ignore storage errors
  }
  return {
    lang: 'en',
    companyName: 'ChurnGuard Workspace',
    currency: 'USD',
    setupCompleted: false,
    churnWindowDays: 60,
    highRiskThreshold: 0.65,
    vipClvPercentile: 0.6,
    categoryMode: 'column_or_rules',
    categoryRules: [],
    demoModeEnabled: true,
    demoBannerDismissed: false,
    segmentLabels: { ...DEFAULT_SEGMENT_LABELS },
    quadrantLabels: { ...DEFAULT_QUADRANT_LABELS },
  }
}

export function saveWorkspacePreferences(prefs: WorkspacePreferences) {
  activeCurrency = prefs.currency
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // ignore storage errors
  }
}

const LANG_NUMBER_LOCALES: Record<Lang, string> = {
  tr: 'tr-TR',
  en: 'en-US',
  de: 'de-DE',
  fr: 'fr-FR',
  es: 'es-ES',
  it: 'it-IT',
  ru: 'ru-RU',
  ar: 'ar-AE',
  zh: 'zh-CN',
  ja: 'ja-JP',
}

export function fmtNumber(value: number, lang: Lang = activeLocaleLang): string {
  const locale = LANG_NUMBER_LOCALES[lang] || SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.code || 'en-US'
  return new Intl.NumberFormat(locale).format(value)
}

export function fmtCurrency(value: number, lang?: Lang): string {
  const meta = SUPPORTED_CURRENCIES.find((c) => c.code === activeCurrency) || SUPPORTED_CURRENCIES[0]
  const locale = LANG_NUMBER_LOCALES[lang || activeLocaleLang] || meta.locale
  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: meta.code,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  }).format(value)
  return formatted.replace(/\uFFE5/g, '¥')
}

export function formatDateTime(iso: string | null | undefined, lang: Lang = activeLocaleLang): string {
  if (!iso) return ''
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  const locale = LANG_NUMBER_LOCALES[lang] || 'en-US'
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt)
}

export function fmtPct(prob: number, digits = 1): string {
  return `${(prob * 100).toFixed(digits)}%`
}
