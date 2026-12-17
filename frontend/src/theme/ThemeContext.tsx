import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  WEB_THEMES,
  THEME_STORAGE_KEY,
  getThemeByKey,
  isValidThemePreference,
  type ThemeKey,
  type ThemePreference,
  type WebTheme,
} from './themes'

interface ThemeContextValue {
  theme: WebTheme
  themePreference: ThemePreference
  resolvedKey: ThemeKey
  isDark: boolean
  setThemePreference: (pref: ThemePreference) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: WEB_THEMES[0],
  themePreference: 'system',
  resolvedKey: 'light',
  isDark: false,
  setThemePreference: () => {},
})

function readSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function readSavedPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (isValidThemePreference(saved)) return saved
  } catch {
    // ignore storage access errors
  }
  return 'system'
}

export function applyDocumentTheme(resolvedKey: ThemeKey): void {
  if (typeof document === 'undefined' || !document.documentElement) return
  const theme = getThemeByKey(resolvedKey)
  const root = document.documentElement
  root.dataset.theme = theme.key
  root.classList.toggle('dark', theme.isDark)
  root.style.colorScheme = theme.isDark ? 'dark' : 'light'

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])')
    ?? document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme.themeColor)
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themePreference, setPreferenceState] = useState<ThemePreference>(readSavedPreference)
  const [systemDark, setSystemDark] = useState<boolean>(readSystemDark)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    setSystemDark(media.matches)
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', handleChange)
      return () => media.removeEventListener('change', handleChange)
    }
    media.addListener?.(handleChange)
    return () => media.removeListener?.(handleChange)
  }, [])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && isValidThemePreference(event.newValue)) {
        setPreferenceState(event.newValue)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const resolvedKey: ThemeKey = themePreference === 'system'
    ? (systemDark ? 'dark' : 'light')
    : themePreference

  const theme = useMemo(() => getThemeByKey(resolvedKey), [resolvedKey])

  useEffect(() => {
    applyDocumentTheme(resolvedKey)
  }, [resolvedKey])

  const setThemePreference = useCallback((pref: ThemePreference) => {
    if (!isValidThemePreference(pref)) return
    setPreferenceState(pref)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, pref)
    } catch {
      // ignore storage write errors
    }
  }, [])

  const value = useMemo<ThemeContextValue>(() => ({
    theme,
    themePreference,
    resolvedKey,
    isDark: theme.isDark,
    setThemePreference,
  }), [theme, themePreference, resolvedKey, setThemePreference])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext)
}

export { WEB_THEMES, type ThemeKey, type ThemePreference, type WebTheme }
