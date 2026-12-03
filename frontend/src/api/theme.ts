export type ThemeMode = 'light' | 'dark' | 'system'

const THEME_KEY = 'churnguard_theme_v2'

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved
  } catch {
    // ignore
  }
  return 'system'
}

export function resolveEffectiveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    return 'light'
  }
  return mode
}

export function applyTheme(mode: ThemeMode) {
  const effective = resolveEffectiveTheme(mode)
  const root = document.documentElement
  if (effective === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
  try {
    localStorage.setItem(THEME_KEY, mode)
  } catch {
    // ignore
  }
}

export function subscribeSystemTheme(onSystemChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const handler = () => onSystemChange()
  mq.addEventListener('change', handler)
  return () => mq.removeEventListener('change', handler)
}
