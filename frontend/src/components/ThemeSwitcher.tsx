import React from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { ThemeMode } from '../api/theme'
import { Lang, translations } from '../i18n/translations'

interface ThemeSwitcherProps {
  mode: ThemeMode
  onChange: (mode: ThemeMode) => void
  lang: Lang
  compact?: boolean
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  mode,
  onChange,
  lang,
  compact = false,
}) => {
  const t = translations[lang].theme

  const options: Array<{
    id: ThemeMode
    label: string
    icon: React.ComponentType<{ className?: string }>
  }> = [
    { id: 'light', label: t.light, icon: Sun },
    { id: 'dark', label: t.dark, icon: Moon },
    { id: 'system', label: t.system, icon: Monitor },
  ]

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold"
    >
      {options.map((opt) => {
        const Icon = opt.icon
        const active = mode === opt.id
        return (
          <button
            key={opt.id}
            type="button"
            title={opt.label}
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
              active
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {!compact && <span className="hidden xl:inline">{opt.label}</span>}
          </button>
        )
      })}
    </div>
  )
}
