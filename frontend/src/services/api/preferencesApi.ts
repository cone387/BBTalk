import { apiClient } from './apiClient'
import { getAccessToken, getCurrentUser } from '../auth'
import { getAuthSessionScope, subscribeAuthSession } from '../authSessionScope'
import {
  THEME_ACCENT_KEY,
  THEME_MODE_KEY,
  THEME_STORAGE_KEY,
  isValidThemeAccent,
  isValidThemeMode,
} from '../../theme/themes'

export type SharedThemeMode = 'system' | 'light' | 'dark'
export type SharedThemeAccent = 'blue' | 'green' | 'rose' | 'orange'

export interface UserPreferences {
  privacy_enabled: boolean
  privacy_timeout_minutes: number
  show_privacy_countdown: boolean
  theme_mode: SharedThemeMode
  theme_accent: SharedThemeAccent
}

type PreferencesListener = (prefs: UserPreferences) => void

const HYDRATED_SESSION_KEY = 'bbtalk_prefs_hydrated_v1'
const HYDRATED_FRESH_MS = 5_000
const PRIVACY_ENABLED_CHANGE_EVENT = 'bbtalk:privacy-enabled-change'

const listeners = new Set<PreferencesListener>()

let cachedScopeKey: string | null = null
let cachedPrefs: UserPreferences | null = null
let inflightScopeKey: string | null = null
let inflightPromise: Promise<UserPreferences | null> | null = null
let writeVersion = 0

subscribeAuthSession(() => {
  cachedScopeKey = null
  cachedPrefs = null
  inflightScopeKey = null
  inflightPromise = null
  writeVersion += 1
  if (!getAccessToken()) {
    try { sessionStorage.removeItem(HYDRATED_SESSION_KEY) } catch { /* ignore */ }
  }
})

function currentScopeKey(): string {
  return `${getAuthSessionScope()}:${getCurrentUser()?.id ?? 'anonymous'}`
}

function readFreshSessionStamp(): UserPreferences | null {
  try {
    const raw = sessionStorage.getItem(HYDRATED_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { userId?: number | null; ts?: number; prefs?: UserPreferences }
    if (!parsed || typeof parsed.ts !== 'number' || !parsed.prefs) return null
    if (Date.now() - parsed.ts > HYDRATED_FRESH_MS) return null
    const currentUserId = getCurrentUser()?.id ?? null
    if (currentUserId === null || parsed.userId !== currentUserId) return null
    return parsed.prefs
  } catch {
    return null
  }
}

function writeSessionStamp(prefs: UserPreferences): void {
  const userId = getCurrentUser()?.id ?? null
  if (userId === null) return
  try {
    sessionStorage.setItem(HYDRATED_SESSION_KEY, JSON.stringify({
      userId,
      ts: Date.now(),
      prefs,
    }))
  } catch { /* ignore */ }
}

function notifyListeners(prefs: UserPreferences): void {
  for (const listener of listeners) {
    try {
      listener(prefs)
    } catch {
      // ignore subscriber errors
    }
  }
}

export function subscribePreferences(listener: PreferencesListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function persistPreferencesToStorage(prefs: Partial<UserPreferences>): void {
  try {
    if (isValidThemeMode(prefs.theme_mode)) {
      localStorage.setItem(THEME_MODE_KEY, prefs.theme_mode)
      localStorage.setItem(THEME_STORAGE_KEY, prefs.theme_mode)
    }
    if (isValidThemeAccent(prefs.theme_accent)) {
      localStorage.setItem(THEME_ACCENT_KEY, prefs.theme_accent)
    }
    if (typeof prefs.privacy_enabled === 'boolean') {
      localStorage.setItem('privacy_enabled', String(prefs.privacy_enabled))
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(PRIVACY_ENABLED_CHANGE_EVENT))
      }
    }
    if (typeof prefs.privacy_timeout_minutes === 'number' && Number.isFinite(prefs.privacy_timeout_minutes)) {
      localStorage.setItem('privacy_timeout_minutes', String(prefs.privacy_timeout_minutes))
    }
    if (typeof prefs.show_privacy_countdown === 'boolean') {
      localStorage.setItem('show_privacy_countdown', String(prefs.show_privacy_countdown))
    }
  } catch {
    // ignore storage errors
  }
}

export function resetPreferencesCache(): void {
  cachedScopeKey = null
  cachedPrefs = null
  inflightScopeKey = null
  inflightPromise = null
  writeVersion += 1
  try { sessionStorage.removeItem(HYDRATED_SESSION_KEY) } catch { /* ignore */ }
}

export function markPreferencesMutated(): void {
  writeVersion += 1
  cachedPrefs = null
  try { sessionStorage.removeItem(HYDRATED_SESSION_KEY) } catch { /* ignore */ }
}

export async function hydrateUserPreferences(options?: {
  force?: boolean
  notify?: boolean
  timeoutMs?: number
}): Promise<UserPreferences | null> {
  if (!getAccessToken()) return null
  const force = options?.force === true
  const notify = options?.notify !== false
  const scopeKey = currentScopeKey()

  if (!force) {
    if (cachedScopeKey === scopeKey && cachedPrefs) {
      if (notify) notifyListeners(cachedPrefs)
      return cachedPrefs
    }
    const freshStamp = readFreshSessionStamp()
    if (freshStamp) {
      cachedScopeKey = scopeKey
      cachedPrefs = freshStamp
      persistPreferencesToStorage(freshStamp)
      if (notify) notifyListeners(freshStamp)
      return freshStamp
    }
    if (inflightPromise && inflightScopeKey === scopeKey) {
      return raceWithTimeout(inflightPromise, options?.timeoutMs)
    }
  }

  const startVersion = writeVersion
  const request = preferencesApi.get()
    .then(prefs => {
      if (currentScopeKey() !== scopeKey || writeVersion !== startVersion) return null
      cachedScopeKey = scopeKey
      cachedPrefs = prefs
      persistPreferencesToStorage(prefs)
      writeSessionStamp(prefs)
      if (notify) notifyListeners(prefs)
      return prefs
    })
    .catch(() => null)
    .finally(() => {
      if (inflightPromise === request) {
        inflightPromise = null
        inflightScopeKey = null
      }
    })

  inflightScopeKey = scopeKey
  inflightPromise = request
  return raceWithTimeout(request, options?.timeoutMs)
}

function raceWithTimeout<T>(promise: Promise<T>, timeoutMs?: number): Promise<T | null> {
  if (typeof timeoutMs !== 'number' || timeoutMs <= 0) return promise
  let timer: ReturnType<typeof setTimeout> | null = null
  const timeout = new Promise<null>(resolve => {
    timer = setTimeout(() => resolve(null), timeoutMs)
  })
  return Promise.race([
    promise.finally(() => {
      if (timer !== null) clearTimeout(timer)
    }),
    timeout,
  ])
}

export const preferencesApi = {
  async get(): Promise<UserPreferences> {
    return apiClient.get<UserPreferences>('/api/v1/bbtalk/settings/preferences')
  },
  async update(patch: Partial<UserPreferences>): Promise<UserPreferences> {
    const scopeKey = currentScopeKey()
    const version = ++writeVersion
    const updated = await apiClient.patch<UserPreferences>('/api/v1/bbtalk/settings/preferences', patch)
    if (currentScopeKey() === scopeKey && version === writeVersion) {
      cachedScopeKey = scopeKey
      cachedPrefs = updated
      persistPreferencesToStorage(updated)
      writeSessionStamp(updated)
      notifyListeners(updated)
    }
    return updated
  },
}
