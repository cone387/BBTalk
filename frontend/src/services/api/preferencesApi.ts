import { apiClient } from './apiClient'

export type SharedThemeMode = 'system' | 'light' | 'dark'
export type SharedThemeAccent = 'blue' | 'green' | 'rose' | 'orange'

export interface UserPreferences {
  privacy_enabled: boolean
  privacy_timeout_minutes: number
  show_privacy_countdown: boolean
  theme_mode: SharedThemeMode
  theme_accent: SharedThemeAccent
}

export const preferencesApi = {
  async get(): Promise<UserPreferences> {
    return apiClient.get<UserPreferences>('/api/v1/bbtalk/settings/preferences')
  },
  async update(patch: Partial<UserPreferences>): Promise<UserPreferences> {
    return apiClient.patch<UserPreferences>('/api/v1/bbtalk/settings/preferences', patch)
  },
}
