import { apiClient } from './apiClient'

export interface ReminderSettings {
  enabled: boolean
  timezone: string
  start: number
  end: number
  minimum: number
  maximum: number
  revision: number
  receiver: string | null
  delivery_enabled?: boolean
}

export interface SaveReminderSettingsPayload {
  enabled: boolean
  timezone: string
  start: number
  end: number
  minimum: number
  maximum: number
  revision: number
  receiver: string | null
  desktop: boolean
}

export const reminderApi = {
  async getSettings(): Promise<ReminderSettings> {
    return apiClient.get<ReminderSettings>('/api/v1/bbtalk/reminders/settings')
  },
  async saveSettings(payload: SaveReminderSettingsPayload): Promise<ReminderSettings> {
    return apiClient.put<ReminderSettings>('/api/v1/bbtalk/reminders/settings', payload)
  },
}
