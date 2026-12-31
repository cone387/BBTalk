import { act, cleanup, render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider } from '../src/theme/ThemeContext'
import AppearanceSettingsPage from '../src/pages/AppearanceSettingsPage'
import { THEME_MODE_KEY, THEME_ACCENT_KEY } from '../src/theme/themes'
import {
  hydrateUserPreferences,
  preferencesApi,
  resetPreferencesCache,
  type UserPreferences,
} from '../src/services/api/preferencesApi'

function mockSystemDark(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

const lightCloudPrefs: UserPreferences = {
  privacy_enabled: true,
  privacy_timeout_minutes: 10,
  show_privacy_countdown: false,
  theme_mode: 'light',
  theme_accent: 'green',
}

describe('Appearance theme system', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    resetPreferencesCache()
    document.documentElement.className = ''
    delete document.documentElement.dataset.theme
    delete document.documentElement.dataset.accent
    mockSystemDark(false)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('supports independent mode and accent combinations including dark + accent', () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <AppearanceSettingsPage />
        </MemoryRouter>
      </ThemeProvider>
    )

    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.documentElement.dataset.accent).toBe('blue')
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    // Switch to dark mode
    fireEvent.click(screen.getByRole('radio', { name: /深色模式/ }))
    expect(localStorage.getItem(THEME_MODE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    // Combine dark mode + rose accent
    fireEvent.click(screen.getByRole('radio', { name: /玫瑰红/ }))
    expect(localStorage.getItem(THEME_ACCENT_KEY)).toBe('rose')
    expect(document.documentElement.dataset.accent).toBe('rose')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    // Switch back to system
    fireEvent.click(screen.getByRole('radio', { name: /跟随系统/ }))
    expect(localStorage.getItem(THEME_MODE_KEY)).toBe('system')
  })

  it('prefetches cloud preferences into storage without flashing the departing page when notify is false, and deduplicates session reads', async () => {
    mockSystemDark(true)
    localStorage.setItem('bbtalk_access_token', 'tok-1')
    const getSpy = vi.spyOn(preferencesApi, 'get').mockResolvedValue(lightCloudPrefs)

    render(
      <ThemeProvider autoHydrate={false}>
        <MemoryRouter>
          <AppearanceSettingsPage />
        </MemoryRouter>
      </ThemeProvider>
    )

    expect(document.documentElement.classList.contains('dark')).toBe(true)

    await act(async () => {
      await hydrateUserPreferences({ force: true, notify: false })
    })

    expect(getSpy).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem(THEME_MODE_KEY)).toBe('light')
    expect(localStorage.getItem(THEME_ACCENT_KEY)).toBe('green')
    expect(localStorage.getItem('privacy_timeout_minutes')).toBe('10')
    expect(localStorage.getItem('show_privacy_countdown')).toBe('false')
    // Departing page remains untouched when notify=false
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    // Subsequent session hydration reuses cache without issuing a duplicate GET and notifies ThemeProvider
    await act(async () => {
      await hydrateUserPreferences()
    })
    expect(getSpy).toHaveBeenCalledTimes(1)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.dataset.theme).toBe('green')
  })

  it('prevents a slow in-flight hydration GET from overwriting a newer explicit theme choice', async () => {
    localStorage.setItem('bbtalk_access_token', 'tok-2')
    let resolveGet!: (value: UserPreferences) => void
    vi.spyOn(preferencesApi, 'get').mockImplementation(
      () => new Promise<UserPreferences>(resolve => { resolveGet = resolve }),
    )
    vi.spyOn(preferencesApi, 'update').mockImplementation(async patch => ({
      ...lightCloudPrefs,
      ...patch,
    }))

    render(
      <ThemeProvider autoHydrate={false}>
        <MemoryRouter>
          <AppearanceSettingsPage />
        </MemoryRouter>
      </ThemeProvider>
    )

    const pendingHydration = hydrateUserPreferences()

    // User explicitly switches to dark while initial GET is still pending
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: /深色模式/ }))
    })
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    // Stale GET returns light afterwards and must be ignored
    await act(async () => {
      resolveGet(lightCloudPrefs)
      await pendingHydration
    })
    expect(localStorage.getItem(THEME_MODE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})
