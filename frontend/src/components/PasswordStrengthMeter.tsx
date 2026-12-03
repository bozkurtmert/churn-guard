import React from 'react'
import { Check, Info, X } from 'lucide-react'
import { Lang, translations } from '../i18n/translations'

interface PasswordStrengthMeterProps {
  password: string
  lang: Lang
  compact?: boolean
}

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({
  password,
  lang,
  compact = false,
}) => {
  if (!password) return null
  const t = translations[lang].passwordMeter

  const checks = [
    { key: 'length', ok: password.length >= 8, label: t.minLength },
    { key: 'upper', ok: /[A-ZÇĞİÖŞÜÄÖÜÉÈÊÀÂÙÛÎÏÔÑÁÍÓÚА-ЯЁ]/.test(password), label: t.uppercase },
    { key: 'lower', ok: /[a-zçğıöşüäöüßéèêàâùûîïôñáíóúа-яё]/.test(password), label: t.lowercase },
    { key: 'digit', ok: /[0-9]/.test(password), label: t.digit },
    { key: 'symbol', ok: /[^A-Za-z0-9\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF]/.test(password), label: t.symbol },
  ]

  const passedCount = checks.filter((c) => c.ok).length
  const missing = checks.filter((c) => !c.ok)

  let level: 'weak' | 'medium' | 'strong'
  let segments = 1
  if (password.length < 6 || passedCount <= 2) {
    level = 'weak'
    segments = 1
  } else if (passedCount <= 3 || password.length < 8) {
    level = 'medium'
    segments = 2
  } else {
    level = 'strong'
    segments = 3
  }

  const levelMeta = {
    weak: { label: t.weak, barColor: 'bg-rose-600', textColor: 'text-rose-600' },
    medium: { label: t.medium, barColor: 'bg-amber-500', textColor: 'text-amber-600' },
    strong: { label: t.strong, barColor: 'bg-emerald-600', textColor: 'text-emerald-600' },
  }[level]

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 text-[11px]">
      <div className="flex items-center justify-between">
        <span className="font-medium text-slate-600">{t.strength}</span>
        <span className={`font-bold ${levelMeta.textColor}`}>{levelMeta.label}</span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors ${
              idx <= segments ? levelMeta.barColor : 'bg-slate-200'
            }`}
          />
        ))}
      </div>

      {!compact ? (
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-0.5">
          {checks.map((c) => (
            <div
              key={c.key}
              className={`flex items-center gap-1 ${c.ok ? 'text-emerald-700' : 'text-slate-500'}`}
            >
              {c.ok ? <Check className="h-3 w-3 shrink-0" /> : <X className="h-3 w-3 shrink-0 text-slate-400" />}
              <span className="truncate">{c.label}</span>
            </div>
          ))}
        </div>
      ) : (
        missing.length > 0 && (
          <p className="text-slate-500">
            {t.missingPrefix}
            {missing.map((m) => m.label).join(', ')}
          </p>
        )
      )}

      {level !== 'strong' && (
        <p className="flex items-start gap-1.5 border-t border-slate-200/80 pt-1.5 text-[10px] leading-snug text-slate-500">
          <Info className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
          <span>{t.nonBlockingNotice}</span>
        </p>
      )}
    </div>
  )
}
