import React, { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Database, LogOut, Menu, RefreshCw, ShieldCheck, UserCheck } from 'lucide-react'
import {
  api,
  AuthUser,
  DashboardOverview,
  getAuthToken,
  getStoredUiLang,
  loadWorkspacePreferences,
  saveWorkspacePreferences,
  setAuthToken,
  setDisplayCurrency,
  setDisplayLocale,
  setStoredUiLang,
  setUnauthorizedHandler,
  WorkspacePreferences,
} from './api/client'
import { applyTheme, loadTheme, subscribeSystemTheme, ThemeMode } from './api/theme'
import { ConfirmImpactConfig, ConfirmImpactModal } from './components/ConfirmImpactModal'
import { CustomerDrawer } from './components/CustomerDrawer'
import { SetupWizardModal } from './components/SetupWizardModal'
import { PageId, Sidebar } from './components/Sidebar'
import { ThemeSwitcher } from './components/ThemeSwitcher'
import { getLangDirection, Lang, translations } from './i18n/translations'
import { CustomersPage } from './pages/CustomersPage'
import { DataMlOpsPage } from './pages/DataMlOpsPage'
import { EmailReportsPage } from './pages/EmailReportsPage'
import { LoginPage } from './pages/LoginPage'
import { CustomerDrilldownFilters, OverviewPage } from './pages/OverviewPage'
import { SettingsPage } from './pages/SettingsPage'
import { SimulatorPage } from './pages/SimulatorPage'

const PAGE_PATHS: Record<PageId, string> = {
  overview: '/',
  customers: '/customers',
  simulator: '/simulator',
  dataMlops: '/data-mlops',
  reports: '/reports',
  settings: '/settings',
}

function pageFromPathname(pathname: string): PageId {
  const clean = pathname.replace(/\/+$/, '') || '/'
  const entry = (Object.entries(PAGE_PATHS) as Array<[PageId, string]>).find(
    ([, path]) => path === clean
  )
  return entry ? entry[0] : 'overview'
}

function customerFromSearch(searchStr: string): string | null {
  try {
    const val = new URLSearchParams(searchStr).get('customer')
    return val && val.trim() ? val.trim() : null
  } catch {
    return null
  }
}

export function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const initial = loadTheme()
    applyTheme(initial)
    return initial
  })

  const setTheme = useCallback((mode: ThemeMode) => {
    applyTheme(mode)
    setThemeState(mode)
  }, [])

  // Follow live OS theme changes automatically when in 'system' (Auto) mode
  useEffect(() => {
    if (theme !== 'system') return
    return subscribeSystemTheme(() => applyTheme('system'))
  }, [theme])

  const [prefs, setPrefs] = useState<WorkspacePreferences>(() => loadWorkspacePreferences())
  const [showSetup, setShowSetup] = useState<boolean>(false)
  const [activePage, setActivePage] = useState<PageId>(() =>
    typeof window !== 'undefined' ? pageFromPathname(window.location.pathname) : 'overview'
  )
  const [customerFilters, setCustomerFilters] = useState<CustomerDrilldownFilters | null>(null)
  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? customerFromSearch(window.location.search) : null
  )
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [demoConfirm, setDemoConfirm] = useState<ConfirmImpactConfig | null>(null)
  const [demoBusy, setDemoBusy] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const navigateTo = useCallback((page: PageId) => {
    setActivePage(page)
    if (typeof window !== 'undefined') {
      const targetPath = PAGE_PATHS[page]
      const url = new URL(window.location.href)
      if (url.pathname !== targetPath) {
        url.pathname = targetPath
        window.history.pushState({ page }, '', url.pathname + url.search)
      }
    }
  }, [])

  const selectCustomer = useCallback((customerId: string | null) => {
    setSelectedCustomerId(customerId)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (customerId) {
        url.searchParams.set('customer', customerId)
      } else {
        url.searchParams.delete('customer')
      }
      window.history.pushState({ customerId }, '', url.pathname + url.search)
    }
  }, [])

  useEffect(() => {
    const onPopState = () => {
      setActivePage(pageFromPathname(window.location.pathname))
      setSelectedCustomerId(customerFromSearch(window.location.search))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const handleLogout = useCallback(() => {
    setAuthToken(null)
    setCurrentUser(null)
    setOverview(null)
    setShowSetup(false)
    setMobileNavOpen(false)
    navigateTo('overview')
  }, [navigateTo])

  useEffect(() => {
    setUnauthorizedHandler(handleLogout)
  }, [handleLogout])

  // Verify existing JWT session on startup via server-side /api/v1/auth/me
  useEffect(() => {
    const token = getAuthToken()
    if (!token) {
      setAuthChecking(false)
      return
    }
    api
      .getMe()
      .then((user) => setCurrentUser(user))
      .catch(() => {
        setAuthToken(null)
        setCurrentUser(null)
      })
      .finally(() => setAuthChecking(false))
  }, [])

  // Sync organization-wide settings from backend DB once authenticated
  useEffect(() => {
    if (!currentUser) return
    api
      .getWorkspaceSettings()
      .then((ws) => {
        const synced: WorkspacePreferences = {
          lang: ws.default_language,
          companyName: ws.company_name,
          currency: ws.currency,
          setupCompleted: ws.setup_completed,
          churnWindowDays: ws.churn_window_days,
          highRiskThreshold: ws.high_risk_threshold,
          vipClvPercentile: ws.vip_clv_percentile,
          categoryMode: ws.category_mode,
          categoryRules: ws.category_rules || [],
          demoModeEnabled: ws.demo_mode_enabled,
          demoBannerDismissed: ws.demo_banner_dismissed,
          segmentLabels: ws.segment_labels,
          quadrantLabels: ws.quadrant_labels,
        }
        setDisplayCurrency(synced.currency)
        saveWorkspacePreferences(synced)
        setPrefs(synced)
        // Only Admins run initial org setup wizard
        if (!ws.setup_completed && currentUser.role === 'admin') {
          setShowSetup(true)
        }
      })
      .catch(() => {})
  }, [currentUser])

  const fetchOverview = useCallback(async () => {
    if (!currentUser) return
    setLoading(true)
    setError(null)
    try {
      const data = await api.getOverview()
      setOverview(data)
    } catch (err: any) {
      setError(err.message || 'Could not reach ChurnGuard API.')
    } finally {
      setLoading(false)
    }
  }, [currentUser])

  useEffect(() => {
    fetchOverview()
  }, [fetchOverview, refreshTrigger])

  const effectiveLang: Lang = currentUser?.preferred_language || prefs.lang

  // Sync <html lang>, RTL/LTR direction, display locale, and dynamic document.title
  useEffect(() => {
    document.documentElement.lang = effectiveLang
    document.documentElement.dir = getLangDirection(effectiveLang)
    setDisplayLocale(effectiveLang)
  }, [effectiveLang])

  useEffect(() => {
    const tLocal = translations[effectiveLang]
    const pageTitleMap: Record<PageId, string> = {
      overview: tLocal.nav.overview,
      customers: tLocal.nav.customers,
      simulator: tLocal.nav.simulator,
      dataMlops: tLocal.nav.dataMlops,
      reports: tLocal.nav.reports,
      settings: tLocal.nav.settings,
    }
    const brand =
      prefs.companyName && prefs.companyName !== 'ChurnGuard Workspace'
        ? prefs.companyName
        : 'ChurnGuard'
    document.title = currentUser ? `${pageTitleMap[activePage]} — ${brand}` : `${brand} — ${tLocal.appTagline}`
  }, [activePage, currentUser, effectiveLang, prefs.companyName])

  if (authChecking) {
    const checkingLang = getStoredUiLang() || prefs.lang
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
        {translations[checkingLang].common.verifyingSession}
      </div>
    )
  }

  if (!currentUser) {
    return (
      <LoginPage
        theme={theme}
        onSetTheme={setTheme}
        onAuthenticated={async (user, chosenLang) => {
          if (chosenLang && chosenLang !== user.preferred_language) {
            setStoredUiLang(chosenLang)
            setCurrentUser({ ...user, preferred_language: chosenLang })
            try {
              const updated = await api.updateMyPreferences(chosenLang)
              setCurrentUser(updated)
            } catch {
              // keep optimistic language preference
            }
          } else {
            setCurrentUser(user)
          }
        }}
      />
    )
  }

  setDisplayCurrency(prefs.currency)
  setDisplayLocale(effectiveLang)
  const isAdmin = currentUser.role === 'admin'
  const t = translations[effectiveLang]

  const handleUpdatePrefs = async (next: WorkspacePreferences) => {
    setDisplayCurrency(next.currency)
    saveWorkspacePreferences(next)
    setPrefs(next)
    const saved = await api.updateWorkspaceSettings(
      {
        company_name: next.companyName,
        default_language: next.lang,
        currency: next.currency,
        setup_completed: next.setupCompleted,
        churn_window_days: next.churnWindowDays,
        high_risk_threshold: next.highRiskThreshold,
        vip_clv_percentile: next.vipClvPercentile,
        category_mode: next.categoryMode,
        category_rules: next.categoryRules,
        segment_labels: next.segmentLabels,
        quadrant_labels: next.quadrantLabels,
      },
      true
    )
    const synced: WorkspacePreferences = {
      lang: saved.default_language,
      companyName: saved.company_name,
      currency: saved.currency,
      setupCompleted: saved.setup_completed,
      churnWindowDays: saved.churn_window_days,
      highRiskThreshold: saved.high_risk_threshold,
      vipClvPercentile: saved.vip_clv_percentile,
      categoryMode: saved.category_mode,
      categoryRules: saved.category_rules || [],
      demoModeEnabled: saved.demo_mode_enabled,
      demoBannerDismissed: saved.demo_banner_dismissed,
      segmentLabels: saved.segment_labels,
      quadrantLabels: saved.quadrant_labels,
    }
    saveWorkspacePreferences(synced)
    setPrefs(synced)
    if (saved.retrained) {
      setRefreshTrigger((v) => v + 1)
    }
  }

  const handleUpdatePersonalLang = async (nextLang: Lang) => {
    setStoredUiLang(nextLang)
    const updatedUser = await api.updateMyPreferences(nextLang)
    setCurrentUser(updatedUser)
  }

  const handleCompleteSetup = async (next: WorkspacePreferences, goToUpload = false) => {
    let finalPrefs = { ...next, setupCompleted: true }
    if (next.lang === 'tr' && next.segmentLabels.Champions === 'Champions') {
      try {
        const presetRes = await api.resetWorkspaceLabels('tr')
        finalPrefs = {
          ...finalPrefs,
          segmentLabels: presetRes.segment_labels,
          quadrantLabels: presetRes.quadrant_labels,
        }
      } catch {
        // ignore
      }
    }
    await handleUpdatePrefs(finalPrefs)
    // Also sync the Admin's own preferred_language so chosen Setup language takes effect immediately!
    try {
      const updatedUser = await api.updateMyPreferences(finalPrefs.lang)
      setCurrentUser(updatedUser)
    } catch {
      // ignore
    }
    setShowSetup(false)
    if (goToUpload) {
      navigateTo('dataMlops')
    }
  }

  const handleDataUpdated = () => {
    setRefreshTrigger((v) => v + 1)
  }

  const handleDrillDownCustomers = (filters: CustomerDrilldownFilters) => {
    setCustomerFilters({ ...filters })
    navigateTo('customers')
  }

  const applyDemoModePatch = async (patch: {
    demo_mode_enabled?: boolean
    demo_banner_dismissed?: boolean
  }) => {
    setDemoBusy(true)
    try {
      const ws = await api.updateDemoMode(patch)
      const next: WorkspacePreferences = {
        ...prefs,
        demoModeEnabled: ws.demo_mode_enabled,
        demoBannerDismissed: ws.demo_banner_dismissed,
      }
      saveWorkspacePreferences(next)
      setPrefs(next)
      setDemoConfirm(null)
    } finally {
      setDemoBusy(false)
    }
  }

  const handleRequestDisableDemo = () => {
    setDemoConfirm({
      title: t.demoBanner.confirmDisableTitle,
      danger: true,
      impacts: [t.demoBanner.confirmDisableImpact1, t.demoBanner.confirmDisableImpact2],
      confirmLabel: t.demoBanner.confirmDisableBtn,
      onConfirm: () => applyDemoModePatch({ demo_mode_enabled: false }),
    })
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activePage={activePage}
        onNavigate={navigateTo}
        lang={effectiveLang}
        companyName={prefs.companyName}
        currentUser={currentUser}
        onLogout={handleLogout}
        modelName={overview?.kpis.model_name}
        rocAuc={overview?.kpis.model_roc_auc}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Global Top Yellow Demo Mode Warning Banner (Admins Only) */}
        {isAdmin && prefs.demoModeEnabled && !prefs.demoBannerDismissed && (
          <div className="z-30 flex flex-wrap items-center justify-between gap-2.5 border-b border-amber-300 bg-amber-100 px-4 py-2 text-xs text-amber-950 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              <span className="leading-snug">
                <strong>{t.demoBanner.title}</strong> {t.demoBanner.body}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={demoBusy}
                onClick={handleRequestDisableDemo}
                className="rounded-md bg-amber-800 px-3 py-1 text-[11px] font-bold text-white shadow-xs transition hover:bg-amber-900 disabled:opacity-50"
              >
                {t.demoBanner.disableBtn}
              </button>
              <button
                type="button"
                disabled={demoBusy}
                onClick={() => applyDemoModePatch({ demo_banner_dismissed: true })}
                className="rounded-md border border-amber-500 bg-white px-3 py-1 text-[11px] font-semibold text-amber-950 shadow-2xs transition hover:bg-amber-50 disabled:opacity-50"
              >
                {t.demoBanner.dismissBtn}
              </button>
            </div>
          </div>
        )}
        {/* Top Context Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-xs text-slate-600">
            <button
              type="button"
              aria-label={t.nav.openMenu}
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Database className="hidden h-4 w-4 shrink-0 text-indigo-600 sm:block" />
            <span className="hidden shrink-0 font-medium text-slate-400 xl:inline">
              {t.topbar.activeDataset}:
            </span>
            <span
              className="truncate font-semibold text-slate-900"
              title={overview?.active_dataset?.name || undefined}
            >
              {overview?.active_dataset?.name || t.common.loading}
            </span>
            {overview?.active_dataset?.source_type === 'demo' && (
              <button
                type="button"
                onClick={() => isAdmin && navigateTo('dataMlops')}
                className="hidden shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20 hover:bg-amber-100 md:inline-flex"
              >
                {t.demoBanner.sampleDataBadge}
              </button>
            )}
            {overview?.active_dataset && (
              <span className="hidden shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 2xl:inline">
                {overview.active_dataset.date_min} → {overview.active_dataset.date_max}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeSwitcher mode={theme} onChange={setTheme} lang={effectiveLang} compact />

            <button
              onClick={handleDataUpdated}
              title={t.topbar.refresh}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">{t.topbar.refresh}</span>
            </button>

            <div className="hidden h-5 w-px bg-slate-200 sm:block" />

            <div className="hidden items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs md:flex">
              {isAdmin ? (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              ) : (
                <UserCheck className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              )}
              <span className="max-w-[120px] truncate font-semibold text-slate-800">
                {currentUser.full_name}
              </span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                  isAdmin ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {isAdmin ? t.auth.adminRole : t.auth.employeeRole}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title={t.auth.signOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.auth.signOut}</span>
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
              <p className="font-bold">{t.topbar.backendError}</p>
              <p className="mt-1">{error}</p>
              <button
                onClick={fetchOverview}
                className="mt-3 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {t.common.retry}
              </button>
            </div>
          ) : !overview && loading ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              {t.common.initializingApp}
            </div>
          ) : (
            <>
              {activePage === 'overview' && overview && (
                <OverviewPage
                  data={overview}
                  lang={effectiveLang}
                  segmentLabels={prefs.segmentLabels}
                  quadrantLabels={prefs.quadrantLabels}
                  onSelectCustomer={selectCustomer}
                  onNavigatePage={navigateTo}
                  onDrillDownCustomers={handleDrillDownCustomers}
                />
              )}
              {activePage === 'customers' && (
                <CustomersPage
                  lang={effectiveLang}
                  segmentLabels={prefs.segmentLabels}
                  quadrantLabels={prefs.quadrantLabels}
                  initialFilters={customerFilters}
                  onSelectCustomer={selectCustomer}
                  refreshTrigger={refreshTrigger}
                />
              )}
              {activePage === 'simulator' && (
                <SimulatorPage
                  lang={effectiveLang}
                  quadrantLabels={prefs.quadrantLabels}
                  highRiskThreshold={prefs.highRiskThreshold}
                  onSelectCustomer={selectCustomer}
                />
              )}
              {activePage === 'dataMlops' && (
                <DataMlOpsPage
                  lang={effectiveLang}
                  isAdmin={isAdmin}
                  defaultChurnWindow={prefs.churnWindowDays}
                  onDataUpdated={handleDataUpdated}
                />
              )}
              {activePage === 'reports' && (
                <EmailReportsPage
                  lang={effectiveLang}
                  isAdmin={isAdmin}
                  currency={prefs.currency}
                />
              )}
              {activePage === 'settings' && (
                <SettingsPage
                  prefs={prefs}
                  effectiveLang={effectiveLang}
                  theme={theme}
                  currentUser={currentUser}
                  onSavePrefs={handleUpdatePrefs}
                  onUpdateDemoMode={applyDemoModePatch}
                  onUpdatePersonalLang={handleUpdatePersonalLang}
                  onSetTheme={setTheme}
                  onOpenSetupWizard={() => setShowSetup(true)}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Global Slide-over Customer Intelligence Drawer */}
      <CustomerDrawer
        customerId={selectedCustomerId}
        lang={effectiveLang}
        segmentLabels={prefs.segmentLabels}
        quadrantLabels={prefs.quadrantLabels}
        onClose={() => selectCustomer(null)}
      />

      {/* First-launch / Re-runnable Workspace Setup Wizard (Admin Only) */}
      {showSetup && isAdmin && (
        <SetupWizardModal
          initialPrefs={prefs}
          onClose={() => setShowSetup(false)}
          onComplete={handleCompleteSetup}
        />
      )}

      {/* Demo Mode Confirmation Modal */}
      <ConfirmImpactModal
        config={demoConfirm}
        lang={effectiveLang}
        busy={demoBusy}
        onClose={() => setDemoConfirm(null)}
      />
    </div>
  )
}

export default App
