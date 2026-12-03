import React from 'react'
import { ArrowUpRight, LucideIcon } from 'lucide-react'

interface KpiCardProps {
  title: string
  value: string
  subtitle?: string
  icon: LucideIcon
  accent?: 'rose' | 'indigo' | 'emerald' | 'amber' | 'slate'
  onClick?: () => void
  actionHint?: string
}

const ACCENT_MAP = {
  rose: 'bg-rose-50 text-rose-600',
  indigo: 'bg-indigo-50 text-indigo-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  slate: 'bg-slate-100 text-slate-700',
}

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'indigo',
  onClick,
  actionHint,
}) => (
  <div
    role={onClick ? 'button' : undefined}
    tabIndex={onClick ? 0 : undefined}
    onClick={onClick}
    onKeyDown={(e) => {
      if (onClick && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        onClick()
      }
    }}
    className={`group rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition ${
      onClick
        ? 'cursor-pointer hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md'
        : 'hover:border-slate-300'
    }`}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{title}</p>
        <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</p>
        {subtitle && <p className="mt-1.5 text-xs text-slate-500">{subtitle}</p>}
        {onClick && actionHint && (
          <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 opacity-80 group-hover:opacity-100">
            <span>{actionHint}</span>
            <ArrowUpRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </p>
        )}
      </div>
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${ACCENT_MAP[accent]}`}>
        <Icon className="h-5 w-5" />
      </div>
    </div>
  </div>
)
