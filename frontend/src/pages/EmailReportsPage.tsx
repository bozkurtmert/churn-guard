import React, { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Lock, Mail, Plus, Save, Send, Server, ShieldCheck, Trash2, Unlock, Users, Wifi } from 'lucide-react'
import { api, formatDateTime } from '../api/client'
import { Badge } from '../components/Badge'
import { ConfirmImpactConfig, ConfirmImpactModal } from '../components/ConfirmImpactModal'
import { Lang, SUPPORTED_LANGUAGES, tpl, translations } from '../i18n/translations'

interface EmailReportsPageProps {
  lang: Lang
  isAdmin: boolean
  currency: string
}

interface TeamGroup {
  name: string
  emails: string[]
}

export const EmailReportsPage: React.FC<EmailReportsPageProps> = ({ lang, isAdmin, currency }) => {
  const t = translations[lang]

  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com')
  const [smtpPort, setSmtpPort] = useState(587)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [hasPassword, setHasPassword] = useState(false)
  const [useTls, setUseTls] = useState(true)
  const [fromEmail, setFromEmail] = useState('analytics@company.com')
  const [fromName, setFromName] = useState('ChurnGuard Analytics')
  const [recipientsText, setRecipientsText] = useState('ceo@company.com, crm-lead@company.com')
  const [teamGroups, setTeamGroups] = useState<TeamGroup[]>([
    { name: 'Executive Board', emails: ['ceo@company.com', 'cfo@company.com'] },
    { name: 'CRM & Retention Team', emails: ['crm-lead@company.com', 'marketing@company.com'] },
  ])
  const [applyToAll, setApplyToAll] = useState(true)
  const [lockedByAdmin, setLockedByAdmin] = useState(false)
  const [showSmtpEditor, setShowSmtpEditor] = useState(true)
  const [schedule, setSchedule] = useState<'manual' | 'daily' | 'weekly'>('weekly')
  const [isConfigured, setIsConfigured] = useState(false)

  const [reportType, setReportType] = useState<'executive_summary' | 'high_risk_alert'>('executive_summary')
  const [reportLang, setReportLang] = useState<Lang>(lang)
  const [customNote, setCustomNote] = useState('')
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  const [logs, setLogs] = useState<any[]>([])

  const [saving, setSaving] = useState(false)
  const [testingConn, setTestingConn] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupEmails, setNewGroupEmails] = useState('')
  const [sending, setSending] = useState(false)
  const [confirmModal, setConfirmModal] = useState<ConfirmImpactConfig | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const loadLogs = () => {
    api.getEmailLogs().then(setLogs).catch(() => {})
  }

  useEffect(() => {
    api.getSmtpConfig().then((cfg) => {
      setSmtpHost(cfg.smtp_host)
      setSmtpPort(cfg.smtp_port)
      setUsername(cfg.username)
      setHasPassword(cfg.has_password)
      setUseTls(cfg.use_tls)
      setFromEmail(cfg.from_email)
      setFromName(cfg.from_name)
      setRecipientsText((cfg.recipients || []).join(', '))
      if (Array.isArray(cfg.team_groups) && cfg.team_groups.length > 0) {
        setTeamGroups(cfg.team_groups)
      }
      setApplyToAll(cfg.apply_to_all_employees ?? true)
      setLockedByAdmin(Boolean(cfg.locked_by_admin))
      setSchedule(cfg.schedule_frequency || 'weekly')
      setIsConfigured(cfg.is_configured)
      if (!isAdmin || (cfg.is_configured && (cfg.apply_to_all_employees || cfg.locked_by_admin))) {
        setShowSmtpEditor(false)
      }
    })
    loadLogs()
  }, [])

  useEffect(() => {
    setReportLang(lang)
  }, [lang])

  useEffect(() => {
    const timer = setTimeout(() => {
      api
        .previewEmailReport({
          language: reportLang,
          report_type: reportType,
          custom_note: customNote,
        })
        .then((res) => setPreview({ subject: res.subject, html: res.html }))
        .catch(() => {})
    }, 180)
    return () => clearTimeout(timer)
  }, [reportLang, reportType, customNote, currency])

  const applyPreset = (provider: 'gmail' | 'outlook' | 'corporate') => {
    if (provider === 'gmail') {
      setSmtpHost('smtp.gmail.com')
      setSmtpPort(587)
      setUseTls(true)
    } else if (provider === 'outlook') {
      setSmtpHost('smtp.office365.com')
      setSmtpPort(587)
      setUseTls(true)
    } else {
      setSmtpHost('mail.company.com')
      setSmtpPort(587)
      setUseTls(true)
    }
  }

  const toggleGroupEmails = (group: TeamGroup) => {
    const current = recipientsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const set = new Set(current)
    const allPresent = group.emails.every((e) => set.has(e))
    if (allPresent) {
      group.emails.forEach((e) => set.delete(e))
    } else {
      group.emails.forEach((e) => set.add(e))
    }
    setRecipientsText(Array.from(set).join(', '))
  }

  const executeSaveConfig = async () => {
    setSaving(true)
    setFeedback(null)
    try {
      const recipients = recipientsText
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean)
      const res = await api.updateSmtpConfig({
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        username,
        password: password || null,
        use_tls: useTls,
        from_email: fromEmail,
        from_name: fromName,
        recipients,
        team_groups: teamGroups,
        apply_to_all_employees: applyToAll,
        locked_by_admin: lockedByAdmin,
        schedule_frequency: schedule,
      })
      setIsConfigured(res.is_configured)
      if (password) setHasPassword(true)
      setPassword('')
      if (res.is_configured && applyToAll) {
        setShowSmtpEditor(false)
      }
      setConfirmModal(null)
      setFeedback({ type: 'ok', text: t.reports.savedOrgToast })
    } catch (err: any) {
      setConfirmModal(null)
      setFeedback({ type: 'err', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault()
    setConfirmModal({
      title: t.reports.confirmSmtpTitle,
      impacts: [
        tpl(t.reports.confirmSmtpImpact1, { host: smtpHost, port: smtpPort, from: fromEmail }),
        t.reports.confirmSmtpImpact2,
      ],
      onConfirm: executeSaveConfig,
    })
  }

  const handleTestSmtpConnection = async () => {
    setTestingConn(true)
    setFeedback(null)
    try {
      const res = await api.testSmtpConnection({
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        username,
        password: password || undefined,
        use_tls: useTls,
      })
      let localizedMsg = res.message
      if (res.code === 'missing_fields') localizedMsg = t.reports.smtpMissingFields
      else if (res.code === 'auth_ok') localizedMsg = t.reports.smtpAuthOk
      else if (res.code === 'conn_failed') localizedMsg = t.reports.smtpConnFailed
      setFeedback({ type: res.ok ? 'ok' : 'err', text: localizedMsg })
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message })
    } finally {
      setTestingConn(false)
    }
  }

  const handleAddTeamGroup = () => {
    const name = newGroupName.trim()
    const emails = newGroupEmails
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.includes('@'))
    if (!name || emails.length === 0) return
    setTeamGroups((prev) => [...prev, { name, emails }])
    setNewGroupName('')
    setNewGroupEmails('')
  }

  const handleSendReport = async (dryRun: boolean) => {
    setSending(true)
    setFeedback(null)
    try {
      const recipients = recipientsText
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean)
      const res = await api.sendEmailReport({
        recipients,
        language: reportLang,
        dry_run: dryRun,
        include_top_n: 8,
        report_type: reportType,
        custom_note: customNote,
      })
      const statusLabel =
        res.status === 'sent'
          ? t.reports.statusSent
          : res.status === 'dry_run'
            ? t.reports.statusDryRun
            : t.reports.statusFailed
      let localizedReason = res.message
      if (res.code === 'dry_run_selected') localizedReason = t.reports.dryRunMsg
      else if (res.code === 'smtp_unconfigured') localizedReason = t.reports.smtpUnconfiguredMsg
      else if (res.code === 'sent') localizedReason = t.reports.sentMsg
      else if (res.code === 'failed') localizedReason = `${t.reports.failedMsg} ${res.message || ''}`.trim()
      setFeedback({
        type: res.status === 'failed' ? 'err' : 'ok',
        text: `${statusLabel} — ${localizedReason}`,
      })
      loadLogs()
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{t.reports.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{t.reports.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {applyToAll && (
            <Badge variant="indigo">
              <Users className="h-3.5 w-3.5" />
              {t.reports.orgSharedBadge}
            </Badge>
          )}
          <Badge variant={isConfigured ? 'success' : 'slate'}>
            <ShieldCheck className="h-3.5 w-3.5" />
            {isConfigured ? t.reports.configuredBadge : t.reports.demoBadge}
          </Badge>
        </div>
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

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-5">
          {(!showSmtpEditor || !isAdmin) ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    {t.reports.smtpReadyTitle}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                    {tpl(t.reports.smtpReadyDesc, { email: fromEmail })}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowSmtpEditor(true)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    {lockedByAdmin ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    {t.reports.adminEdit}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSaveConfig}
              className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Server className="h-4 w-4 text-indigo-600" />
                    {t.reports.smtpTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">{t.reports.smtpSub}</p>
                </div>
                {isConfigured && (
                  <button
                    type="button"
                    onClick={() => setShowSmtpEditor(false)}
                    className="text-xs font-semibold text-slate-400 hover:text-slate-700"
                  >
                    {t.reports.collapse}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset('gmail')}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  Google Workspace / Gmail
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('outlook')}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  Microsoft 365 / Outlook
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('corporate')}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  {t.reports.customSmtp}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="col-span-2">
                  <label className="font-medium text-slate-600">{t.reports.host}</label>
                  <input
                    type="text"
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-600">{t.reports.port}</label>
                  <input
                    type="number"
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-medium text-slate-600">{t.reports.username}</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t.placeholders.smtpUsername}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-600">{t.reports.password}</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={hasPassword ? '••••••••••••' : '••••••••'}
                    title={t.reports.passwordHint}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-medium text-slate-600">{t.reports.fromEmail}</label>
                  <input
                    type="email"
                    value={fromEmail}
                    onChange={(e) => setFromEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-600">{t.reports.fromName}</label>
                  <input
                    type="text"
                    value={fromName}
                    onChange={(e) => setFromName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-indigo-100 bg-indigo-50/50 p-3 text-xs">
                <label className="flex items-start gap-2 font-semibold text-indigo-950">
                  <input
                    type="checkbox"
                    checked={applyToAll}
                    onChange={(e) => setApplyToAll(e.target.checked)}
                    className="mt-0.5 rounded accent-indigo-600"
                  />
                  <span>{t.reports.applyToAllLabel}</span>
                </label>
                <label className="flex items-start gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={lockedByAdmin}
                    onChange={(e) => setLockedByAdmin(e.target.checked)}
                    className="mt-0.5 rounded accent-indigo-600"
                  />
                  <span>{t.reports.lockSmtpLabel}</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={useTls}
                    onChange={(e) => setUseTls(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  {t.reports.useTls}
                </label>

                <select
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value as any)}
                  className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="manual">{t.reports.scheduleManual}</option>
                  <option value="daily">{t.reports.scheduleDaily}</option>
                  <option value="weekly">{t.reports.scheduleWeekly}</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleTestSmtpConnection}
                  disabled={testingConn || saving}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Wifi className="h-3.5 w-3.5" />
                  {testingConn ? t.reports.testingConn : t.reports.testConnBtn}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {t.reports.saveSettings}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Mail className="h-4 w-4 text-indigo-600" />
              {t.reports.sendTitle}
            </h3>

            <div className="text-xs">
              <p className="font-medium text-slate-600">{t.reports.quickTeams}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {teamGroups.map((g, idx) => (
                  <div key={`${g.name}-${idx}`} className="inline-flex items-center gap-0.5 rounded-full border border-indigo-200 bg-indigo-50/70">
                    <button
                      type="button"
                      onClick={() => toggleGroupEmails(g)}
                      className="inline-flex items-center gap-1 rounded-l-full px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <Users className="h-3 w-3" />
                      {g.name} ({g.emails.length})
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        aria-label={`Remove ${g.name}`}
                        onClick={() => setTeamGroups((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-r-full pr-2 pl-0.5 py-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {isAdmin && (
                <div className="mt-2.5 grid grid-cols-1 gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder={t.reports.groupNamePlaceholder}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] sm:col-span-4"
                  />
                  <input
                    type="text"
                    value={newGroupEmails}
                    onChange={(e) => setNewGroupEmails(e.target.value)}
                    placeholder={t.reports.groupEmailsPlaceholder}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] sm:col-span-6"
                  />
                  <button
                    type="button"
                    onClick={handleAddTeamGroup}
                    className="inline-flex items-center justify-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 sm:col-span-2"
                  >
                    <Plus className="h-3 w-3" /> {t.common.add}
                  </button>
                </div>
              )}
            </div>

            <div className="text-xs">
              <label className="font-medium text-slate-600">{t.reports.recipients}</label>
              <input
                type="text"
                value={recipientsText}
                onChange={(e) => setRecipientsText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="flex flex-col justify-end">
                <label className="font-medium text-slate-600">{t.reports.reportType}</label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as any)}
                  className="mt-1 h-9 w-full truncate rounded-lg border border-slate-200 px-2.5 text-xs font-medium"
                >
                  <option value="executive_summary">{t.reports.typeExecutive}</option>
                  <option value="high_risk_alert">{t.reports.typeAlert}</option>
                </select>
              </div>
              <div className="flex flex-col justify-end">
                <label className="font-medium text-slate-600">{t.reports.reportLang}</label>
                <select
                  value={reportLang}
                  onChange={(e) => setReportLang(e.target.value as Lang)}
                  className="mt-1 h-9 w-full truncate rounded-lg border border-slate-200 px-2.5 text-xs font-medium"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="font-medium text-slate-600">{t.reports.customNote}</label>
              <textarea
                rows={2}
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder={t.placeholders.analystNote}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => handleSendReport(false)}
                disabled={sending}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {t.reports.sendLive}
              </button>
              <button
                onClick={() => handleSendReport(true)}
                disabled={sending}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                {t.reports.sendDryRun}
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-6 xl:col-span-7">
          <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-xs">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t.reports.previewTitle}
              </p>
              {preview && (
                <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                  {t.reports.subjectLabel}: {preview.subject}
                </p>
              )}
            </div>
            <div className="bg-slate-100 p-3">
              {preview ? (
                <iframe
                  title="Email Preview"
                  srcDoc={preview.html}
                  className="h-[520px] w-full rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <div className="flex h-64 items-center justify-center text-sm text-slate-400">
                  {t.reports.renderingPreview}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900">{t.reports.logsTitle}</h3>
            {logs.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">{t.reports.noLogs}</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {logs.map((log) => (
                  <div key={log.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 font-semibold text-slate-800">{log.subject}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {t.reports.toLabel}: {(log.recipients || []).join(', ')}
                        {log.created_at && (
                          <span className="ml-2 text-slate-400 tabular-nums">
                            · {formatDateTime(log.created_at, lang)}
                          </span>
                        )}
                      </p>
                    </div>
                    <Badge
                      variant={
                        log.status === 'sent'
                          ? 'success'
                          : log.status === 'dry_run'
                            ? 'indigo'
                            : 'danger'
                      }
                    >
                      {log.status === 'sent'
                        ? t.reports.statusSent
                        : log.status === 'dry_run'
                          ? t.reports.statusDryRun
                          : t.reports.statusFailed}
                    </Badge>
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
        busy={saving}
        onClose={() => setConfirmModal(null)}
      />
    </div>
  )
}
