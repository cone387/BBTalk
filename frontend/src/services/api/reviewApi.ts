import { apiClient } from './apiClient'
import { transformBBTalk } from './bbtalkApi'
import type { BBTalk } from '../../types'

export interface OnThisDayResponse {
  date: string
  timezone: string
  items: BBTalk[]
}

export interface RandomWalkResponse {
  items: BBTalk[]
  total: number
}

function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export const reviewApi = {
  async getOnThisDay(tz?: string, limit = 10): Promise<OnThisDayResponse> {
    const timezone = tz || getBrowserTimezone()
    const raw = await apiClient.get<{ date: string; timezone: string; items: unknown[] }>(
      '/api/v1/bbtalk/review/on-this-day',
      { tz: timezone, limit },
    )
    return {
      date: raw.date,
      timezone: raw.timezone,
      items: (raw.items || []).map(transformBBTalk),
    }
  },

  async getRandom(excludeUid?: string, limit = 1): Promise<RandomWalkResponse> {
    const params: Record<string, string | number> = { limit }
    if (excludeUid) params.exclude_uid = excludeUid
    const raw = await apiClient.get<{ items: unknown[]; total: number }>(
      '/api/v1/bbtalk/review/random',
      params,
    )
    return {
      items: (raw.items || []).map(transformBBTalk),
      total: raw.total || 0,
    }
  },
}
