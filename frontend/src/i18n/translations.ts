import type { CurrencyCode } from '../api/client'
import { ar } from './locales/ar'
import { de } from './locales/de'
import { en, type TranslationSchema } from './locales/en'
import { es } from './locales/es'
import { fr } from './locales/fr'
import { it } from './locales/it'
import { ja } from './locales/ja'
import { ru } from './locales/ru'
import { tr } from './locales/tr'
import { zh } from './locales/zh'

export type Lang = 'en' | 'tr' | 'de' | 'ru' | 'ar' | 'zh' | 'ja' | 'es' | 'fr' | 'it'
export type { TranslationSchema }

export interface LanguageOption {
  code: Lang
  nativeName: string
  englishName: string
  dir: 'ltr' | 'rtl'
  defaultCurrency: CurrencyCode
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', dir: 'ltr', defaultCurrency: 'TRY' },
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', defaultCurrency: 'USD' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr', defaultCurrency: 'EUR' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr', defaultCurrency: 'EUR' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr', defaultCurrency: 'EUR' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian', dir: 'ltr', defaultCurrency: 'EUR' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr', defaultCurrency: 'RUB' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl', defaultCurrency: 'AED' },
  { code: 'zh', nativeName: '中文', englishName: 'Chinese', dir: 'ltr', defaultCurrency: 'CNY' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr', defaultCurrency: 'JPY' },
]

export function isValidLang(value: unknown): value is Lang {
  return typeof value === 'string' && SUPPORTED_LANGUAGES.some((l) => l.code === value)
}

export function getLangDirection(lang: Lang): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr'
}

export function getDefaultCurrencyForLang(lang: Lang): CurrencyCode {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.defaultCurrency || 'USD'
}

export function tpl(template: string, vars: Record<string, string | number>): string {
  let out = template
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(String(v))
  }
  return out
}

export const translations: Record<Lang, TranslationSchema> = {
  en,
  tr,
  de,
  fr,
  es,
  it,
  ru,
  ar,
  zh,
  ja,
}
