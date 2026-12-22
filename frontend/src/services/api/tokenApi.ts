import { apiClient } from './apiClient'

export interface ApiTokenItem {
  id: number
  name: string
  token_prefix: string
  created_at: string | null
  last_used_at: string | null
  expires_at: string | null
}

export interface CreatedApiToken extends ApiTokenItem {
  token: string
}

export const tokenApi = {
  async list(): Promise<ApiTokenItem[]> {
    const res = await apiClient.get<{ items: ApiTokenItem[] }>('/api/v1/bbtalk/auth/tokens')
    return res.items || []
  },
  async create(name: string, expiresInDays: number | null): Promise<CreatedApiToken> {
    return apiClient.post<CreatedApiToken>('/api/v1/bbtalk/auth/tokens', {
      name,
      expires_in_days: expiresInDays,
    })
  },
  async revoke(id: number): Promise<void> {
    await apiClient.delete(`/api/v1/bbtalk/auth/tokens/${id}`)
  },
}
