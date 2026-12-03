import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  FolderTree,
  Globe,
  KeyRound,
  Moon,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sun,
  Tags,
  Terminal,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  api,
  AuthUser,
  CategoryMode,
  CategoryRule,
  CurrencyCode,
  DEFAULT_QUADRANT_LABELS,
  DEFAULT_SEGMENT_LABELS,
  resolveQuadrantLabel,
  resolveSegmentLabel,
  SUPPORTED_CURRENCIES,
  WorkspacePreferences,
} from '../api/client'
import { ThemeMode } from '../api/theme'
import { Badge } from '../components/Badge'
import { CategoryConflictResolver } from '../components/CategoryConflictResolver'
import { ConfirmImpactConfig, ConfirmImpactModal } from '../components/ConfirmImpactModal'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { ThemeSwitcher } from '../components/ThemeSwitcher'
import { Lang, SUPPORTED_LANGUAGES, tpl, translations } from '../i18n/translations'

interface SettingsPageProps {
  prefs: WorkspacePreferences
  effectiveLang: Lang
  theme: ThemeMode
  currentUser: AuthUser
  onSavePrefs: (next: WorkspacePreferences) => Promise<void> | void
  onUpdateDemoMode: (patch: {
    demo_mode_enabled?: boolean
    demo_banner_dismissed?: boolean
  }) => Promise<void>
  onUpdatePersonalLang: (lang: Lang) => Promise<void>
  onSetTheme: (mode: ThemeMode) => void
  onOpenSetupWizard: () => void
}

const RFM_KEYS = Object.keys(DEFAULT_SEGMENT_LABELS)
const QUADRANT_KEYS = Object.keys(DEFAULT_QUADRANT_LABELS)

export const SettingsPage: React.FC<SettingsPageProps> = ({
  prefs,
  effectiveLang,
  theme,
  currentUser,
  onSavePrefs,
  onUpdateDemoMode,
  onUpdatePersonalLang,
  onSetTheme,
  onOpenSetupWizard,
}) => {
  const isAdmin = currentUser.role === 'admin'
  const t = translations[effectiveLang]

  const [personalLang, setPersonalLang] = useState<Lang>(effectiveLang)
  const [orgLang, setOrgLang] = useState<Lang>(prefs.lang)
  const [companyName, setCompanyName] = useState(prefs.companyName)
  const [currency, setCurrency] = useState<CurrencyCode>(prefs.currency)
  const [churnWindowDays, setChurnWindowDays] = useState(prefs.churnWindowDays || 60)
  const [highRiskThreshold, setHighRiskThreshold] = useState(prefs.highRiskThreshold || 0.65)
  const [vipClvPercentile, setVipClvPercentile] = useState(prefs.vipClvPercentile || 0.6)
  const [categoryMode, setCategoryMode] = useState<CategoryMode>(prefs.categoryMode || 'column_or_rules')
  const [categoryRules, setCategoryRules] = useState<CategoryRule[]>(prefs.categoryRules || [])
  const [newCatName, setNewCatName] = useState('')
  const [newCatKeywords, setNewCatKeywords] = useState('')
  const [testProdText, setTestProdText] = useState('')
  const [testCatResult, setTestCatResult] = useState<{
    status: 'matched' | 'unmatched' | 'ambiguous'
    detected_category: string | null
    matched_by_rule: boolean
    matched_keyword: string | null
    matches: Array<{ category: string; matched_keywords: string[] }>
  } | null>(null)
  const [segmentLabels, setSegmentLabels] = useState<Record<string, string>>(prefs.segmentLabels)
  const [quadrantLabels, setQuadrantLabels] = useState<Record<string, string>>(prefs.quadrantLabels)
  const [saving, setSaving] = useState(false)
  const [userActionBusy, setUserActionBusy] = useState(false)
  const [confirmModal, setConfirmModal] = useState<ConfirmImpactConfig | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [curPw, setCurPw] = useState('')
  const [nextPw, setNextPw] = useState('')
  const [nextPwConfirm, setNextPwConfirm] = useState('')
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwSuccess, setPwSuccess] = useState<string | null>(null)
  const [changingPw, setChangingPw] = useState(false)

  const [users, setUsers] = useState<AuthUser[]>([])
  const [newName, setNewName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState<'admin' | 'analyst'>('analyst')
  const [userFormError, setUserFormError] = useState<string | null>(null)
  const [creatingUser, setCreatingUser] = useState(false)

  useEffect(() => {
    setPersonalLang(effectiveLang)
    setOrgLang(prefs.lang)
    setCompanyName(prefs.companyName)
    setCurrency(prefs.currency)
    setChurnWindowDays(prefs.churnWindowDays || 60)
    setHighRiskThreshold(prefs.highRiskThreshold || 0.65)
    setVipClvPercentile(prefs.vipClvPercentile || 0.6)
    setCategoryMode(prefs.categoryMode || 'column_or_rules')
    setCategoryRules(prefs.categoryRules || [])
    setSegmentLabels(prefs.segmentLabels)
    setQuadrantLabels(prefs.quadrantLabels)
  }, [prefs, effectiveLang])

  const loadUsers = () => {
    if (!isAdmin) return
    api.listUsers().then(setUsers).catch(() => {})
  }

  useEffect(() => {
    loadUsers()
  }, [isAdmin])

  const handleSavePersonalLang = async (nextLang: Lang) => {
    setPersonalLang(nextLang)
    await onUpdatePersonalLang(nextLang)
    setFeedback({ type: 'ok', text: translations[nextLang].settings.personalLangSaved })
    setTimeout(() => setFeedback(null), 2200)
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    setPwError(null)
    setPwSuccess(null)
    if (!curPw.trim() || !nextPw.trim() || !nextPwConfirm.trim()) {
      setPwError(t.settings.pwRequiredErr)
      return
    }
    if (nextPw.length < 8) {
      setPwError(t.settings.pwMinLengthErr)
      return
    }
    if (nextPw !== nextPwConfirm) {
      setPwError(t.settings.pwMismatch)
      return
    }
    setChangingPw(true)
    try {
      await api.changeMyPassword(curPw, nextPw)
      setCurPw('')
      setNextPw('')
      setNextPwConfirm('')
      setPwSuccess(t.settings.pwUpdated)
      setFeedback({ type: 'ok', text: t.settings.pwUpdated })
    } catch (err: any) {
      setPwError(err.message)
    } finally {
      setChangingPw(false)
    }
  }

  const executeSaveOrgSettings = async () => {
    setSaving(true)
    setFeedback(null)
    try {
      await onSavePrefs({
        ...prefs,
        lang: orgLang,
        companyName: companyName.trim() || 'ChurnGuard Workspace',
        currency,
        setupCompleted: true,
        churnWindowDays,
        highRiskThreshold,
        vipClvPercentile,
        categoryMode,
        categoryRules,
        segmentLabels,
        quadrantLabels,
      })
      setConfirmModal(null)
      setFeedback({ type: 'ok', text: t.settings.savedMsg })
      setTimeout(() => setFeedback(null), 2500)
    } catch (err: any) {
      setConfirmModal(null)
      setFeedback({ type: 'err', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  const handleSaveOrgSettings = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin) return

    const impacts: string[] = []
    if (churnWindowDays !== prefs.churnWindowDays) {
      impacts.push(tpl(t.settings.impactChurnWindow, { from: prefs.churnWindowDays, to: churnWindowDays }))
    }
    if (Math.round(highRiskThreshold * 100) !== Math.round(prefs.highRiskThreshold * 100)) {
      impacts.push(
        tpl(t.settings.impactHighRisk, {
          from: Math.round(prefs.highRiskThreshold * 100),
          to: Math.round(highRiskThreshold * 100),
        })
      )
    }
    if (Math.round((1 - vipClvPercentile) * 100) !== Math.round((1 - prefs.vipClvPercentile) * 100)) {
      impacts.push(t.settings.impactVip)
    }
    if (
      categoryMode !== prefs.categoryMode ||
      JSON.stringify(categoryRules) !== JSON.stringify(prefs.categoryRules)
    ) {
      impacts.push(t.settings.impactCategory)
    }
    if (
      JSON.stringify(segmentLabels) !== JSON.stringify(prefs.segmentLabels) ||
      JSON.stringify(quadrantLabels) !== JSON.stringify(prefs.quadrantLabels)
    ) {
      impacts.push(t.settings.impactSegments)
    }
    if (companyName.trim() !== prefs.companyName || currency !== prefs.currency) {
      impacts.push(tpl(t.settings.impactIdentity, { company: companyName.trim(), currency }))
    }
    if (impacts.length === 0) {
      impacts.push(t.settings.impactDefault)
    }

    setConfirmModal({
      title: t.settings.confirmSaveTitle,
      impacts,
      onConfirm: executeSaveOrgSettings,
    })
  }

  const handleLoadPreset = async (preset: 'en' | 'tr') => {
    if (!isAdmin) return
    try {
      const res = await api.resetWorkspaceLabels(preset)
      setSegmentLabels(res.segment_labels)
      setQuadrantLabels(res.quadrant_labels)
      await onSavePrefs({
        ...prefs,
        lang: orgLang,
        companyName: companyName.trim() || 'ChurnGuard Workspace',
        currency,
        segmentLabels: res.segment_labels,
        quadrantLabels: res.quadrant_labels,
      })
      setFeedback({ type: 'ok', text: t.settings.savedMsg })
      setTimeout(() => setFeedback(null), 2200)
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message })
    }
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin) return
    setFeedback(null)
    setUserFormError(null)
    if (!newName.trim() || !newEmail.trim() || !newPassword.trim()) {
      setUserFormError(t.settings.pwRequiredErr)
      return
    }
    if (newPassword.length < 8) {
      setUserFormError(t.settings.pwMinLengthErr)
      return
    }
    setCreatingUser(true)
    try {
      await api.createUser({
        full_name: newName,
        email: newEmail,
        password: newPassword,
        role: newRole,
      })
      setNewName('')
      setNewEmail('')
      setNewPassword('')
      setNewRole('analyst')
      loadUsers()
      setFeedback({ type: 'ok', text: t.settings.userCreatedMsg })
    } catch (err: any) {
      setUserFormError(err.message)
    } finally {
      setCreatingUser(false)
    }
  }

  const handleToggleRole = (u: AuthUser) => {
    const nextRole = u.role === 'admin' ? 'analyst' : 'admin'
    setConfirmModal({
      title: t.settings.changeRoleTitle,
      danger: nextRole === 'admin',
      impacts: [
        tpl(
          nextRole === 'admin' ? t.settings.changeRoleAdminImpact : t.settings.changeRoleEmpImpact,
          { name: u.full_name, email: u.email }
        ),
      ],
      confirmLabel: t.settings.changeRoleConfirm,
      onConfirm: async () => {
        setUserActionBusy(true)
        try {
          await api.updateUser(u.id, { role: nextRole })
          setConfirmModal(null)
          loadUsers()
        } catch (err: any) {
          setConfirmModal(null)
          setFeedback({ type: 'err', text: err.message })
        } finally {
          setUserActionBusy(false)
        }
      },
    })
  }

  const handleDeleteUser = (u: AuthUser) => {
    setConfirmModal({
      title: t.settings.deleteUserTitle,
      intro: t.confirmModal.destructiveIntro,
      danger: true,
      impacts: [
        tpl(t.settings.deleteUserImpact1, { name: u.full_name, email: u.email }),
        t.settings.deleteUserImpact2,
      ],
      confirmLabel: t.settings.deleteUserConfirm,
      onConfirm: async () => {
        setUserActionBusy(true)
        try {
          await api.deleteUser(u.id)
          setConfirmModal(null)
          loadUsers()
        } catch (err: any) {
          setConfirmModal(null)
          setFeedback({ type: 'err', text: err.message })
        } finally {
          setUserActionBusy(false)
        }
      },
    })
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {isAdmin ? t.settings.title : t.settings.myPreferencesTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {isAdmin ? t.settings.subtitle : t.settings.myPreferencesSub}
          </p>
        </div>
        <Badge variant={isAdmin ? 'indigo' : 'slate'}>
          {isAdmin ? <ShieldCheck className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
          {isAdmin ? t.settings.adminAccessBadge : t.settings.employeeBadge}
        </Badge>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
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

      {/* Personal Preferences Card */}
      <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Globe className="h-4 w-4 text-indigo-600" />
              {t.settings.personalLangTitle}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{t.settings.personalLangSub}</p>
          </div>
          <select
            value={personalLang}
            onChange={(e) => handleSavePersonalLang(e.target.value as Lang)}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} ({l.englishName})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              {theme === 'dark' ? (
                <Moon className="h-4 w-4 text-indigo-500" />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" />
              )}
              {t.settings.appearanceTitle}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{t.settings.appearanceSub}</p>
          </div>
          <ThemeSwitcher mode={theme} onChange={onSetTheme} lang={effectiveLang} />
        </div>

        {/* Self-Service Password Change */}
        <form onSubmit={handleChangePassword} noValidate className="space-y-3 border-t border-slate-100 pt-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <KeyRound className="h-4 w-4 text-indigo-600" />
              {t.settings.changePwTitle}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{t.settings.changePwSub}</p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="password"
              value={curPw}
              onChange={(e) => {
                setCurPw(e.target.value)
                if (pwError) setPwError(null)
              }}
              placeholder={t.settings.currentPassword}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-4"
            />
            <input
              type="password"
              value={nextPw}
              onChange={(e) => {
                setNextPw(e.target.value)
                if (pwError) setPwError(null)
              }}
              placeholder={t.settings.newPassword}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-3"
            />
            <input
              type="password"
              value={nextPwConfirm}
              onChange={(e) => {
                setNextPwConfirm(e.target.value)
                if (pwError) setPwError(null)
              }}
              placeholder={t.auth.confirmPassword}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-3"
            />
            <button
              type="submit"
              disabled={changingPw}
              className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 sm:col-span-2"
            >
              {changingPw ? t.common.saving : t.settings.changePwBtn}
            </button>
          </div>
          {pwError && (
            <p className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{pwError}</span>
            </p>
          )}
          {pwSuccess && (
            <p className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{pwSuccess}</span>
            </p>
          )}
          <PasswordStrengthMeter password={nextPw} lang={effectiveLang} compact />
        </form>
      </div>

      {/* Non-admin account summary */}
      {!isAdmin && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">{t.settings.accountDetailsTitle}</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <span className="text-slate-500">{t.auth.fullName}</span>
              <p className="mt-0.5 font-semibold text-slate-900">{currentUser.full_name}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <span className="text-slate-500">{t.auth.email}</span>
              <p className="mt-0.5 font-semibold text-slate-900">{currentUser.email}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <span className="text-slate-500">{t.settings.assignedRole}</span>
              <p className="mt-0.5 font-semibold text-slate-900">{t.settings.employeeRoleFull}</p>
            </div>
          </div>
        </div>
      )}

      {/* Admin Organization Settings */}
      {isAdmin && (
        <form onSubmit={handleSaveOrgSettings} className="space-y-6">
          <div className="space-y-5 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Users className="h-4 w-4 text-indigo-600" />
                  {t.settings.orgConfigTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{t.settings.generalSub}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">{t.settings.companyLabel}</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder={t.placeholders.companyName}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  {t.settings.orgDefaultLangLabel}
                </label>
                <select
                  value={orgLang}
                  onChange={(e) => setOrgLang(e.target.value as Lang)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName} ({l.englishName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">{t.settings.currencyLabel}</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  {SUPPORTED_CURRENCIES.map((cur) => (
                    <option key={cur.code} value={cur.code}>
                      {cur.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Sliders className="h-3.5 w-3.5 text-indigo-600" />
                  {t.settings.rulesTitle}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: t.settings.presetGroceryShort, days: 30, risk: 0.6, vipTop: 30 },
                    { label: t.settings.presetRetailShort, days: 60, risk: 0.65, vipTop: 40 },
                    { label: t.settings.presetApparelShort, days: 90, risk: 0.65, vipTop: 30 },
                    { label: t.settings.presetB2bShort, days: 150, risk: 0.7, vipTop: 20 },
                  ].map((s) => (
                    <button
                      key={s.days}
                      type="button"
                      onClick={() => {
                        setChurnWindowDays(s.days)
                        setHighRiskThreshold(s.risk)
                        setVipClvPercentile(Number((1 - s.vipTop / 100).toFixed(2)))
                      }}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t.settings.churnWindowDays}</label>
                  <input
                    type="number"
                    min={14}
                    max={365}
                    value={churnWindowDays}
                    onChange={(e) => setChurnWindowDays(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t.settings.highRiskPct}</label>
                  <input
                    type="number"
                    min={20}
                    max={95}
                    value={Math.round(highRiskThreshold * 100)}
                    onChange={(e) => setHighRiskThreshold(Number(e.target.value) / 100)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t.settings.vipCutoffPct}</label>
                  <input
                    type="number"
                    min={5}
                    max={70}
                    value={Math.round((1 - vipClvPercentile) * 100)}
                    onChange={(e) => setVipClvPercentile(Math.max(0.3, Math.min(0.95, 1 - Number(e.target.value) / 100)))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <FolderTree className="h-4 w-4 text-indigo-600" />
                  {t.settings.catTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{t.settings.catSub}</p>
              </div>
              <select
                value={categoryMode}
                onChange={(e) => setCategoryMode(e.target.value as CategoryMode)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="column_or_rules">{t.settings.catModeHybrid}</option>
                <option value="column_only">{t.settings.catModeColumn}</option>
                <option value="rules_only">{t.settings.catModeRules}</option>
              </select>
            </div>

            {categoryMode !== 'column_only' && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-500">{t.settings.catCommaHint}</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder={t.placeholders.categoryName}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-4"
                  />
                  <input
                    type="text"
                    value={newCatKeywords}
                    onChange={(e) => setNewCatKeywords(e.target.value)}
                    placeholder={t.placeholders.categoryKeywords}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-6"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCatName.trim()) return
                      const kws = newCatKeywords.split(',').map((s) => s.trim()).filter(Boolean)
                      setCategoryRules((prev) => [...prev, { name: newCatName.trim(), keywords: kws }])
                      setNewCatName('')
                      setNewCatKeywords('')
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" /> {t.common.add}
                  </button>
                </div>
              </div>
            )}

            {categoryRules.length === 0 ? (
              <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                {t.settings.catNoRules}
              </p>
            ) : (
              <div className="space-y-2">
                {categoryRules.map((rule, idx) => (
                  <div
                    key={`${rule.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{rule.name}</span>
                      <span className="ml-2 text-slate-500">
                        ← {rule.keywords.length ? rule.keywords.join(', ') : rule.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCategoryRules((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {categoryRules.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <FlaskConical className="h-4 w-4 text-indigo-600" />
                  <input
                    type="text"
                    value={testProdText}
                    onChange={(e) => setTestProdText(e.target.value)}
                    placeholder={t.placeholders.testProductShort}
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!testProdText.trim()) return
                      const res = await api.testCategoryRule(testProdText, categoryRules, categoryMode)
                      setTestCatResult(res)
                    }}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    {t.common.test}
                  </button>
                  {testCatResult && testCatResult.status === 'matched' && (
                    <Badge variant="success">
                      ✓ {testCatResult.detected_category}
                      {testCatResult.matched_keyword ? ` ("${testCatResult.matched_keyword}")` : ''}
                    </Badge>
                  )}
                  {testCatResult && testCatResult.status === 'unmatched' && (
                    <Badge variant="warning">{t.settings.catNoMatch}</Badge>
                  )}
                </div>

                {testCatResult && testCatResult.status === 'ambiguous' && (
                  <CategoryConflictResolver
                    inputText={testProdText.trim()}
                    matches={testCatResult.matches}
                    lang={effectiveLang}
                    canEdit={isAdmin}
                    onResolve={async (selectedCats) => {
                      const phrase = testProdText.trim()
                      if (!phrase || selectedCats.length === 0) return
                      let updated: CategoryRule[]
                      if (selectedCats.length === 1) {
                        const target = selectedCats[0]
                        updated = categoryRules.map((r) =>
                          r.name === target
                            ? { ...r, keywords: r.keywords.includes(phrase) ? r.keywords : [...r.keywords, phrase] }
                            : r
                        )
                      } else {
                        const combined = selectedCats.join(' + ')
                        const exists = categoryRules.some((r) => r.name === combined)
                        updated = exists
                          ? categoryRules.map((r) =>
                              r.name === combined
                                ? { ...r, keywords: r.keywords.includes(phrase) ? r.keywords : [...r.keywords, phrase] }
                                : r
                            )
                          : [{ name: combined, keywords: [phrase] }, ...categoryRules]
                      }
                      setCategoryRules(updated)
                      const retested = await api.testCategoryRule(phrase, updated, categoryMode)
                      setTestCatResult(retested)
                    }}
                  />
                )}
              </div>
            )}
          </div>

          <div className="space-y-5 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Tags className="h-4 w-4 text-indigo-600" />
                  {t.settings.segmentsTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{t.settings.segmentsSub}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleLoadPreset('tr')}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  Türkçe
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadPreset('en')}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  English
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {RFM_KEYS.map((key) => {
                const defaultLocalized = resolveSegmentLabel(key, undefined, effectiveLang)
                return (
                  <div
                    key={key}
                    className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5"
                  >
                    <span className="w-40 shrink-0 truncate text-xs font-medium text-slate-600" title={defaultLocalized}>
                      {defaultLocalized}
                    </span>
                    <input
                      type="text"
                      value={segmentLabels[key] ?? defaultLocalized}
                      onChange={(e) =>
                        setSegmentLabels((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                )
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {QUADRANT_KEYS.map((key) => {
                const defaultLocalized = resolveQuadrantLabel(
                  key,
                  undefined,
                  t.quadrants[key as keyof typeof t.quadrants]?.name
                )
                return (
                  <div
                    key={key}
                    className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5"
                  >
                    <span className="w-40 shrink-0 truncate text-xs font-medium text-slate-600" title={defaultLocalized}>
                      {defaultLocalized}
                    </span>
                    <input
                      type="text"
                      value={quadrantLabels[key] ?? defaultLocalized}
                      onChange={(e) =>
                        setQuadrantLabels((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                )
              })}
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? t.common.saving : t.settings.saveOrgBtn}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Admin Team & User Management */}
      {isAdmin && (
        <div className="space-y-5 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              {t.settings.teamTitle}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{t.settings.teamSub}</p>
          </div>

          <form onSubmit={handleCreateUser} noValidate className="space-y-2.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <input
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value)
                  if (userFormError) setUserFormError(null)
                }}
                placeholder={t.placeholders.employeeFullName}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-3"
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value)
                  if (userFormError) setUserFormError(null)
                }}
                placeholder={t.placeholders.employeeEmail}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-3"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value)
                  if (userFormError) setUserFormError(null)
                }}
                placeholder={t.settings.setPasswordPlaceholder}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:col-span-2"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'admin' | 'analyst')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium sm:col-span-2"
              >
                <option value="analyst">{t.auth.employeeRole}</option>
                <option value="admin">{t.auth.adminRole}</option>
              </select>
              <button
                type="submit"
                disabled={creatingUser}
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 sm:col-span-2"
              >
                {t.settings.addUserBtn}
              </button>
            </div>
            <PasswordStrengthMeter password={newPassword} lang={effectiveLang} compact />
            {userFormError && (
              <p className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{userFormError}</span>
              </p>
            )}
          </form>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {users.map((u) => {
              const isSelf = u.id === currentUser.id
              return (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {u.full_name}{' '}
                      {isSelf && (
                        <span className="ml-1 text-[11px] font-normal text-indigo-600">
                          ({t.common.you})
                        </span>
                      )}
                    </p>
                    <p className="text-slate-500">{u.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={u.role === 'admin' ? 'indigo' : 'slate'}>
                      {u.role === 'admin' ? t.auth.adminRole : t.auth.employeeRole}
                    </Badge>
                    {!isSelf && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleRole(u)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {u.role === 'admin' ? t.settings.makeEmployee : t.settings.makeAdmin}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Admin Demo Mode & Security Control */}
      {isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="max-w-xl">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">{t.demoBanner.cardTitle}</h3>
              <Badge variant={prefs.demoModeEnabled ? 'warning' : 'success'}>
                {prefs.demoModeEnabled ? t.demoBanner.enabledBadge : t.demoBanner.disabledBadge}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">{t.demoBanner.cardDesc}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {prefs.demoModeEnabled && prefs.demoBannerDismissed && (
              <button
                type="button"
                onClick={() => onUpdateDemoMode({ demo_banner_dismissed: false })}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {t.demoBanner.showWarningAgain}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const nextEnabled = !prefs.demoModeEnabled
                setConfirmModal({
                  title: nextEnabled ? t.demoBanner.confirmEnableTitle : t.demoBanner.confirmDisableTitle,
                  danger: !nextEnabled,
                  impacts: nextEnabled
                    ? [t.demoBanner.confirmEnableImpact]
                    : [t.demoBanner.confirmDisableImpact1, t.demoBanner.confirmDisableImpact2],
                  confirmLabel: nextEnabled ? t.demoBanner.confirmEnableBtn : t.demoBanner.confirmDisableBtn,
                  onConfirm: async () => {
                    await onUpdateDemoMode({
                      demo_mode_enabled: nextEnabled,
                      ...(nextEnabled ? { demo_banner_dismissed: false } : {}),
                    })
                    setConfirmModal(null)
                    setFeedback({
                      type: 'ok',
                      text: nextEnabled ? t.demoBanner.enabledToast : t.demoBanner.disabledToast,
                    })
                  },
                })
              }}
              className={`rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-xs ${
                prefs.demoModeEnabled
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {prefs.demoModeEnabled ? t.demoBanner.disableModeBtn : t.demoBanner.enableBtn}
            </button>
          </div>
        </div>
      )}

      {/* Setup Wizard Re-launch Card */}
      {isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{t.settings.onboardingTitle}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{t.settings.onboardingSub}</p>
          </div>
          <button
            type="button"
            onClick={onOpenSetupWizard}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t.settings.rerunSetupBtn}
          </button>
        </div>
      )}

      {/* Developer / API Reference Card */}
      {isAdmin && (
        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Terminal className="h-4 w-4 text-indigo-600" />
              {t.settings.systemTitle}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{t.settings.systemSub}</p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-3 font-mono text-slate-700">
              <span className="font-bold text-indigo-600">POST</span> /api/v1/ml/predict
            </div>
            <div className="rounded-lg bg-slate-50 p-3 font-mono text-slate-700">
              <span className="font-bold text-indigo-600">POST</span> /api/v1/data/ingest
            </div>
          </div>
          <a
            href="/docs"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
          >
            <span>{t.settings.openSwagger}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      <ConfirmImpactModal
        config={confirmModal}
        lang={effectiveLang}
        busy={saving || userActionBusy}
        onClose={() => setConfirmModal(null)}
      />
    </div>
  )
}
