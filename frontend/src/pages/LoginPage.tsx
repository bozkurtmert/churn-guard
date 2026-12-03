import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Globe,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react'
import {
  api,
  AuthUser,
  getStoredUiLang,
  setAuthToken,
  setStoredUiLang,
} from '../api/client'
import { ThemeMode } from '../api/theme'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import {
  getLangDirection,
  isValidLang,
  Lang,
  SUPPORTED_LANGUAGES,
  translations,
} from '../i18n/translations'

interface LoginPageProps {
  theme: ThemeMode
  onSetTheme: (mode: ThemeMode) => void
  onAuthenticated: (user: AuthUser, chosenLang?: Lang) => void
}

export const LoginPage: React.FC<LoginPageProps> = ({
  theme,
  onSetTheme,
  onAuthenticated,
}) => {
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false)
  const [configLoaded, setConfigLoaded] = useState(false)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [demoMode, setDemoMode] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uiLang, setUiLang] = useState<Lang>(() => getStoredUiLang() || 'tr')
  const [companyName, setCompanyName] = useState<string>('')

  useEffect(() => {
    api
      .getAuthConfig()
      .then((cfg) => {
        setNeedsInitialSetup(Boolean(cfg.needs_initial_setup))
        setDemoMode(cfg.demo_mode)
        const stored = getStoredUiLang()
        if (!stored && isValidLang(cfg.default_language)) {
          setUiLang(cfg.default_language)
        }
        if (cfg.company_name && cfg.company_name !== 'ChurnGuard Workspace') {
          setCompanyName(cfg.company_name)
        }
      })
      .catch(() => setDemoMode(false))
      .finally(() => setConfigLoaded(true))
  }, [])

  useEffect(() => {
    document.documentElement.lang = uiLang
    document.documentElement.dir = getLangDirection(uiLang)
  }, [uiLang])

  const t = translations[uiLang]

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!password) {
      setError(t.auth.enterPasswordErr)
      return
    }
    if (password.length < 8) {
      setError(t.settings.pwMinLengthErr)
      return
    }
    if (password !== confirmPassword) {
      setError(t.auth.passwordMismatchErr)
      return
    }

    setLoading(true)
    try {
      const res = await api.bootstrapAdmin({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        default_language: uiLang,
      })
      setAuthToken(res.access_token)
      setStoredUiLang(uiLang)
      onAuthenticated(res.user, uiLang)
    } catch (err: any) {
      setError(err.message || t.auth.setupFailedErr)
    } finally {
      setLoading(false)
    }
  }

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await api.login(email, password)
      setAuthToken(res.access_token)
      setStoredUiLang(uiLang)
      onAuthenticated(res.user, uiLang)
    } catch (err: any) {
      setError(err.message || t.auth.authFailedErr)
    } finally {
      setLoading(false)
    }
  }

  const handleDemoLogin = async (role: 'admin' | 'analyst') => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.demoLogin(role)
      setAuthToken(res.access_token)
      setStoredUiLang(uiLang)
      onAuthenticated(res.user, uiLang)
    } catch (err: any) {
      setError(err.message || t.auth.demoFailedErr)
    } finally {
      setLoading(false)
    }
  }

  if (!configLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
        {t.auth.loadingApp}
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">
                {companyName || 'ChurnGuard'}
              </h1>
              <p className="text-[11px] font-medium text-slate-500">{t.appTagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <ThemeSwitcher mode={theme} onChange={onSetTheme} lang={uiLang} compact />
            <div className="relative flex items-center">
              <Globe className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" />
              <select
                aria-label="Language"
                value={uiLang}
                onChange={(e) => {
                  const next = e.target.value as Lang
                  setUiLang(next)
                  setStoredUiLang(next)
                }}
                className="rounded-lg border border-slate-200 bg-white py-1 pl-7 pr-2 text-[11px] font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Body: First-Run Admin Creation OR Normal Login */}
        <div className="space-y-5 px-7 py-6">
          {needsInitialSetup ? (
            <>
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                  <ShieldCheck className="h-3 w-3" />
                  {t.auth.firstRunBadge}
                </span>
                <h2 className="mt-2 text-base font-bold text-slate-900">{t.auth.firstRunTitle}</h2>
                <p className="mt-1 text-xs text-slate-500">{t.auth.firstRunSub}</p>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleBootstrapAdmin} className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t.auth.fullName}</label>
                  <div className="relative mt-1">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.placeholders.adminFullName}
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">{t.auth.email}</label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t.placeholders.adminEmail}
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">{t.auth.password}</label>
                  <div className="relative mt-1">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <PasswordStrengthMeter password={password} lang={uiLang} />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">{t.auth.confirmPassword}</label>
                  <div className="relative mt-1">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
                >
                  <span>{loading ? '...' : t.auth.createAdminBtn}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            </>
          ) : (
            <>
              <div>
                <h2 className="break-keep text-base font-bold text-slate-900">{t.auth.signInTitle}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{t.auth.securityNote}</p>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t.auth.email}</label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t.placeholders.adminEmail}
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700">{t.auth.password}</label>
                  <div className="relative mt-1">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
                >
                  <span>{loading ? '...' : t.auth.signIn}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>

              {demoMode && (
                <div className="space-y-2.5 border-t border-slate-100 pt-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {t.auth.demoSection}
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoLogin('admin')}
                      className="flex flex-col items-start rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-100/70 disabled:opacity-50"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                        <ShieldCheck className="h-4 w-4 text-indigo-600" />
                        {t.auth.tryAdmin}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoLogin('analyst')}
                      className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-3 text-left shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <UserCheck className="h-4 w-4 text-slate-600" />
                        {t.auth.tryEmployee}
                      </span>
                    </button>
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
