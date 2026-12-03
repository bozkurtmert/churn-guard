import React from 'react'

type Variant = 'danger' | 'warning' | 'success' | 'indigo' | 'slate'

const STYLES: Record<Variant, string> = {
  danger: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  warning: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  success: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  indigo: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20',
  slate: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20',
}

export const Badge: React.FC<{
  variant?: Variant
  children: React.ReactNode
  className?: string
}> = ({ variant = 'slate', children, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STYLES[variant]} ${className}`}
  >
    {children}
  </span>
)
