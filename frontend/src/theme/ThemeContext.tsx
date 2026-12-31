import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  THEME_ACCENTS,
  THEME_STORAGE_KEY,
  THEME_MODE_KEY,
  THEME_ACCENT_KEY,
  getAccentByKey,
  isValidThemeAccent,
  isValidThemeMode,
  type AccentOption,
  type ThemeAccent,
  type ThemeMode,
  type ThemePreference,
} from './themes'
import { getAccessToken } from '../services/auth'
import { subscribeAuthSession } from '../services/authSessionScope'
import { hydrateUserPreferences, markPreferencesMutated, preferencesApi, subscribePreferences } from '../services/api/preferencesApi'

interface ThemeContextValue {
  themeMode: ThemeMode
  themeAccent: ThemeAccent
  accent: AccentOption
  isDark: boolean
  /** Display label for current appearance */
  summaryLabel: string
  setThemeMode: (mode: ThemeMode) => void
  setThemeAccent: (accent: ThemeAccent) => void
  /** Legacy helper for quick toggle / backward compatibility */
  setThemePreference: (pref: ThemePreference) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'system',
  themeAccent: 'blue',
  accent: THEME_ACCENTS[0],
  isDark: false,
  summaryLabel: '跟随系统',
  setThemeMode: () => {},
  setThemeAccent: () => {},
  setThemePreference: () => {},
})

function readSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return Boolean(window.matchMedia('(prefers-color-scheme: dark)')?.matches)
}

function readInitialModeAndAccent(): { mode: ThemeMode; accent: ThemeAccent } {
  try {
    const savedMode = localStorage.getItem(THEME_MODE_KEY)
    const savedAccent = localStorage.getItem(THEME_ACCENT_KEY)
    if (isValidThemeMode(savedMode) || isValidThemeAccent(savedAccent)) {
      return {
        mode: isValidThemeMode(savedMode) ? savedMode : 'system',
        accent: isValidThemeAccent(savedAccent) ? savedAccent : 'blue',
      }
    }
    // Migrate legacy single-key storage
    const legacy = localStorage.getItem(THEME_STORAGE_KEY)
    if (legacy === 'dark') return { mode: 'dark', accent: 'blue' }
    if (legacy === 'light') return { mode: 'light', accent: 'blue' }
    if (legacy === 'green' || legacy === 'rose' || legacy === 'orange') {
      return { mode: 'light', accent: legacy }
    }
  } catch {
    // ignore storage errors
  }
  return { mode: 'system', accent: 'blue' }
}

export function applyDocumentTheme(isDark: boolean, accent: ThemeAccent): void {
  if (typeof document === 'undefined' || !document.documentElement) return
  const root = document.documentElement
  root.dataset.theme = isDark ? 'dark' : accent === 'blue' ? 'light' : accent
  root.dataset.accent = accent
  root.classList.toggle('dark', isDark)
  root.style.colorScheme = isDark ? 'dark' : 'light'

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])')
    ?? document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', isDark ? '#14161B' : '#F7F8FA')
  }
}

export function ThemeProvider({
  children,
  autoHydrate = true,
}: {
  children: React.ReactNode
  autoHydrate?: boolean
}) {
  const initial = useMemo(() => readInitialModeAndAccent(), [])
  const [themeMode, setThemeModeState] = useState<ThemeMode>(initial.mode)
  const [themeAccent, setThemeAccentState] = useState<ThemeAccent>(initial.accent)
  const [systemDark, setSystemDark] = useState<boolean>(readSystemDark)
  const themeModeRef = useRef<ThemeMode>(themeMode)
  const themeAccentRef = useRef<ThemeAccent>(themeAccent)
  themeModeRef.current = themeMode
  themeAccentRef.current = themeAccent

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    if (!media) return
    const handleChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    setSystemDark(media.matches)
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', handleChange)
      return () => media.removeEventListener('change', handleChange)
    }
    media.addListener?.(handleChange)
    return () => media.removeListener?.(handleChange)
  }, [])

  // Sync theme state whenever preferences are hydrated or updated anywhere in the app
  useEffect(() => {
    return subscribePreferences(prefs => {
      const nextMode = isValidThemeMode(prefs.theme_mode) ? prefs.theme_mode : undefined
      const nextAccent = isValidThemeAccent(prefs.theme_accent) ? prefs.theme_accent : undefined
      if (nextMode) {
        themeModeRef.current = nextMode
        setThemeModeState(nextMode)
      }
      if (nextAccent) {
        themeAccentRef.current = nextAccent
        setThemeAccentState(nextAccent)
      }
      if (nextMode || nextAccent) {
        const resolvedMode = nextMode ?? themeModeRef.current
        const resolvedAccent = nextAccent ?? themeAccentRef.current
        const resolvedDark = resolvedMode === 'dark' || (resolvedMode === 'system' && readSystemDark())
        applyDocumentTheme(resolvedDark, resolvedAccent)
      }
    })
  }, [])

  // Standalone ThemeProvider usage: hydrate shared preferences when authenticated
  useEffect(() => {
    if (!autoHydrate) return
    if (getAccessToken()) {
      void hydrateUserPreferences()
    }
    return subscribeAuthSession(() => {
      if (getAccessToken()) {
        void hydrateUserPreferences()
      }
    })
  }, [autoHydrate])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_MODE_KEY && isValidThemeMode(event.newValue)) {
        setThemeModeState(event.newValue)
      }
      if (event.key === THEME_ACCENT_KEY && isValidThemeAccent(event.newValue)) {
        setThemeAccentState(event.newValue)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const isDark = themeMode === 'dark' || (themeMode === 'system' && systemDark)
  const accent = useMemo(() => getAccentByKey(themeAccent), [themeAccent])

  useEffect(() => {
    applyDocumentTheme(isDark, themeAccent)
  }, [isDark, themeAccent])

  const persistSync = useCallback((patch: { theme_mode?: ThemeMode; theme_accent?: ThemeAccent }) => {
    if (!getAccessToken()) return
    void preferencesApi.update(patch).catch(() => {})
  }, [])

  const setThemeMode = useCallback((mode: ThemeMode) => {
    if (!isValidThemeMode(mode)) return
    markPreferencesMutated()
    setThemeModeState(mode)
    try {
      localStorage.setItem(THEME_MODE_KEY, mode)
      localStorage.setItem(THEME_STORAGE_KEY, mode)
    } catch { /* ignore */ }
    persistSync({ theme_mode: mode })
  }, [persistSync])

  const setThemeAccent = useCallback((nextAccent: ThemeAccent) => {
    if (!isValidThemeAccent(nextAccent)) return
    markPreferencesMutated()
    setThemeAccentState(nextAccent)
    try {
      localStorage.setItem(THEME_ACCENT_KEY, nextAccent)
    } catch { /* ignore */ }
    persistSync({ theme_accent: nextAccent })
  }, [persistSync])

  const setThemePreference = useCallback((pref: ThemePreference) => {
    if (pref === 'system' || pref === 'light' || pref === 'dark') {
      setThemeMode(pref)
    } else if (pref === 'green' || pref === 'rose' || pref === 'orange') {
      setThemeMode('light')
      setThemeAccent(pref)
    }
  }, [setThemeMode, setThemeAccent])

  const modeLabel = themeMode === 'system' ? (isDark ? '跟随系统 · 深色' : '跟随系统 · 浅色') : (themeMode === 'dark' ? '深色' : '浅色')
  const summaryLabel = themeAccent === 'blue' ? modeLabel : `${modeLabel} · ${accent.name}`

  const value = useMemo<ThemeContextValue>(() => ({
    themeMode,
    themeAccent,
    accent,
    isDark,
    summaryLabel,
    setThemeMode,
    setThemeAccent,
    setThemePreference,
  }), [themeMode, themeAccent, accent, isDark, summaryLabel, setThemeMode, setThemeAccent, setThemePreference])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext)
}

export { THEME_ACCENTS, type AccentOption, type ThemeAccent, type ThemeMode, type ThemePreference }
