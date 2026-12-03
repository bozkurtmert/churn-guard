import React from 'react'
import { Lang, translations } from '../i18n/translations'

interface CohortRow {
  cohort: string
  size: number
  retention: Array<number | null>
}

function cellColor(val: number | null): string {
  if (val === null) return 'bg-slate-50 text-slate-400'
  if (val >= 75) return 'bg-indigo-700 text-white'
  if (val >= 50) return 'bg-indigo-600 text-white'
  if (val >= 35) return 'bg-indigo-500 text-white'
  if (val >= 22) return 'bg-indigo-300 text-indigo-950'
  if (val >= 10) return 'bg-indigo-100 text-indigo-900'
  return 'bg-slate-100 text-slate-600'
}

export const CohortHeatmap: React.FC<{ rows: CohortRow[]; lang?: Lang }> = ({
  rows,
  lang = 'en',
}) => {
  const t = translations[lang].cohort
  if (!rows.length) {
    return <p className="text-sm text-slate-500">{t.empty}</p>
  }

  const maxMonths = Math.max(...rows.map((r) => r.retention.length))

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-xs">
        <thead>
          <tr className="text-slate-500">
            <th className="px-2 py-1.5 text-left font-semibold">{t.cohortMonth}</th>
            <th className="px-2 py-1.5 text-right font-semibold">{t.users}</th>
            {Array.from({ length: maxMonths }).map((_, idx) => (
              <th key={idx} className="px-2 py-1.5 text-center font-semibold">
                {`${t.monthPrefix}${idx}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.cohort}>
              <td className="whitespace-nowrap px-2 py-1.5 font-semibold text-slate-700 tabular-nums">
                {r.cohort}
              </td>
              <td className="px-2 py-1.5 text-right font-medium text-slate-500 tabular-nums">
                {r.size}
              </td>
              {r.retention.map((val, idx) => (
                <td
                  key={idx}
                  className={`rounded-md px-2 py-2 text-center font-semibold tabular-nums transition ${cellColor(val)}`}
                >
                  {val === null ? '—' : `${val.toFixed(0)}%`}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
