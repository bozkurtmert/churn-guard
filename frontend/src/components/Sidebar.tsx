import React, { useEffect } from 'react'
import {
  BarChart3,
  Calculator,
  Database,
  ExternalLink,
  LogOut,
  Mail,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { AuthUser } from '../api/client'
import { localizeModelName } from '../i18n/engineLocalization'
import { Lang, translations } from '../i18n/translations'

export type PageId = 'overview' | 'customers' | 'simulator' | 'dataMlops' | 'reports' | 'settings'

interface SidebarProps {
  activePage: PageId
  onNavigate: (page: PageId) => void
  lang: Lang
  companyName: string
  currentUser: AuthUser
  onLogout: () => void
  modelName?: string
  rocAuc?: number
  mobileOpen?: boolean
  onCloseMobile?: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  lang,
  companyName,
  currentUser,
  onLogout,
  modelName,
  rocAuc,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const t = translations[lang]
  const isAdmin = currentUser.role === 'admin'
  const localizedModel = modelName ? localizeModelName(modelName, lang) : '—'

  useEffect(() => {
    if (!mobileOpen || !onCloseMobile) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen, onCloseMobile])

  const analyticsNav: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: t.nav.overview, icon: BarChart3 },
    { id: 'customers', label: t.nav.customers, icon: Users },
    { id: 'simulator', label: t.nav.simulator, icon: Calculator },
  ]

  const operationsNav: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dataMlops', label: t.nav.dataMlops, icon: Database },
    { id: 'reports', label: t.nav.reports, icon: Mail },
  ]

  const handleNav = (id: PageId) => {
    onNavigate(id)
    onCloseMobile?.()
  }

  const navButton = (item: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }) => {
    const Icon = item.icon
    const active = activePage === item.id
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNav(item.id)}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium leading-snug transition ${
          active
            ? 'bg-indigo-600 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
        <span>{item.label}</span>
      </button>
    )
  }

  const sidebarBody = (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-slate-200 bg-white text-slate-900 xl:w-[272px]">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
        <button
          type="button"
          onClick={() => handleNav('overview')}
          title={t.nav.backToOverview}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-1 text-left transition hover:bg-slate-100"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-tight text-slate-900">ChurnGuard</h1>
            <p className="truncate text-[11px] text-slate-500">{companyName}</p>
          </div>
        </button>
        {onCloseMobile && (
          <button
            type="button"
            aria-label={t.nav.closeMenu}
            onClick={onCloseMobile}
            className="ml-2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {t.nav.groupAnalytics}
          </p>
          {analyticsNav.map(navButton)}
        </div>

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {t.nav.groupOperations}
          </p>
          {operationsNav.map(navButton)}
        </div>

        <div className="space-y-1 border-t border-slate-200 pt-3">
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {t.nav.groupGovernance}
          </p>
          {navButton({ id: 'settings', label: t.nav.settings, icon: Settings })}
        </div>
      </nav>

      {/* Mobile User Account Context (shown only inside mobile drawer) */}
      <div className="mx-3 mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 lg:hidden">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {isAdmin ? (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
            ) : (
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            )}
            <span className="truncate text-xs font-bold text-slate-900">{currentUser.full_name}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="truncate text-[11px] text-slate-500">{currentUser.email}</span>
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                isAdmin ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {isAdmin ? t.auth.adminRole : t.auth.employeeRole}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title={t.auth.signOut}
          className="shrink-0 rounded-md border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mx-3 mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-500">
          <span>{t.topbar.modelBadge}</span>
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
        </div>
        <p className="mt-1 truncate text-xs font-semibold text-slate-900">{localizedModel}</p>
        {rocAuc !== undefined && (
          <p className="mt-0.5 text-[11px] font-medium text-indigo-600 tabular-nums">
            {t.nav.accuracyLabel}: {(rocAuc * 100).toFixed(1)}%
          </p>
        )}
        <a
          href="/docs"
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600"
        >
          <span>Swagger {t.topbar.apiDocs}</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </aside>
  )

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:shrink-0">
        {sidebarBody}
      </div>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  )
}
