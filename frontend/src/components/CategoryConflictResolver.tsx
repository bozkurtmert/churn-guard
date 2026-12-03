import React, { useEffect, useState } from 'react'
import { Check, Layers } from 'lucide-react'
import { Lang, tpl, translations } from '../i18n/translations'

interface MatchItem {
  category: string
  matched_keywords: string[]
}

interface CategoryConflictResolverProps {
  inputText: string
  matches: MatchItem[]
  lang: Lang
  canEdit: boolean
  onResolve: (selectedCategories: string[]) => void
}

export const CategoryConflictResolver: React.FC<CategoryConflictResolverProps> = ({
  inputText,
  matches,
  lang,
  canEdit,
  onResolve,
}) => {
  const t = translations[lang].conflictResolver
  const [selected, setSelected] = useState<string[]>([])

  useEffect(() => {
    setSelected([])
  }, [inputText, matches])

  const toggleCategory = (cat: string) => {
    setSelected((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    )
  }

  const allSelected = matches.length > 0 && selected.length === matches.length

  const toggleAll = () => {
    if (allSelected) {
      setSelected([])
    } else {
      setSelected(matches.map((m) => m.category))
    }
  }

  return (
    <div className="mt-2 space-y-2.5 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs text-amber-950">
      <div>
        <p className="font-bold">{tpl(t.title, { count: matches.length })}</p>
        <p className="mt-0.5 text-[11px] text-amber-800">{t.subtitle}</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {matches.map((m) => {
          const isChecked = selected.includes(m.category)
          return (
            <button
              key={m.category}
              type="button"
              disabled={!canEdit}
              onClick={() => toggleCategory(m.category)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                isChecked
                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                  : 'border-amber-300 bg-white text-slate-800 hover:border-indigo-400 hover:bg-indigo-50/60'
              } disabled:opacity-60`}
            >
              <span
                className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${
                  isChecked ? 'border-white bg-white/20' : 'border-slate-300 bg-white'
                }`}
              >
                {isChecked && <Check className="h-2.5 w-2.5" />}
              </span>
              <span>{m.category}</span>
              <span className={`text-[10px] font-normal ${isChecked ? 'text-indigo-100' : 'text-slate-400'}`}>
                ({m.matched_keywords.map((k) => `"${k}"`).join(', ')})
              </span>
            </button>
          )
        })}

        {canEdit && matches.length >= 2 && (
          <button
            type="button"
            onClick={toggleAll}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              allSelected
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            {matches.length === 2 ? t.assignBoth : tpl(t.assignAll, { count: matches.length })}
          </button>
        )}
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/80 pt-2">
          <span className="text-[11px] text-amber-800">
            {selected.length === 0
              ? t.selectAtLeastOne
              : selected.length === 1
                ? tpl(t.singlePreview, { input: inputText, cat: selected[0] })
                : tpl(t.multiPreview, { input: inputText, cats: selected.join(' + ') })}
          </span>
          <button
            type="button"
            disabled={selected.length === 0}
            onClick={() => onResolve(selected)}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
          >
            {t.applyBtn}
          </button>
        </div>
      )}
    </div>
  )
}
