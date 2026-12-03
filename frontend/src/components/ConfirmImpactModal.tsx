import React, { useEffect } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { Lang, translations } from '../i18n/translations'

export interface ConfirmImpactConfig {
  title: string
  intro?: string
  impacts: string[]
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => Promise<void> | void
}

interface ConfirmImpactModalProps {
  config: ConfirmImpactConfig | null
  lang: Lang
  busy?: boolean
  onClose: () => void
}

export const ConfirmImpactModal: React.FC<ConfirmImpactModalProps> = ({
  config,
  lang,
  busy = false,
  onClose,
}) => {
  useEffect(() => {
    if (!config) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [config, busy, onClose])

  if (!config) return null
  const t = translations[lang]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!busy) onClose()
      }}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                config.danger ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t.confirmModal.badge}
              </p>
              <h3 className="text-base font-bold text-slate-900">{config.title}</h3>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-xs font-semibold text-slate-700">
            {config.intro || t.confirmModal.defaultIntro}
          </p>

          <ul className="space-y-2 rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950">
            {config.impacts.map((impact, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600" />
                <span>{impact}</span>
              </li>
            ))}
          </ul>

          <p className="text-xs text-slate-500">{t.confirmModal.surePrompt}</p>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={config.onConfirm}
            className={`rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-xs disabled:opacity-50 ${
              config.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {busy ? t.confirmModal.applying : config.confirmLabel || t.confirmModal.defaultConfirm}
          </button>
        </div>
      </div>
    </div>
  )
}
