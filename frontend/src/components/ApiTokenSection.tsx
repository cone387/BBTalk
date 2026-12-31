import { useCallback, useEffect, useState } from 'react'
import Button from './ui/Button'
import Input from './ui/Input'
import Select, { type SelectOption } from './ui/Select'
import { tokenApi, type ApiTokenItem, type CreatedApiToken } from '../services/api/tokenApi'
import { apiErrorMessage } from '../services/apiErrorMessage'

const EXPIRY_OPTIONS: SelectOption[] = [
  { label: '永久有效', value: 'never' },
  { label: '30 天', value: '30' },
  { label: '90 天', value: '90' },
  { label: '365 天', value: '365' },
]

function formatDate(iso: string | null): string {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export default function ApiTokenSection({ disabled = false }: { disabled?: boolean }) {
  const [tokens, setTokens] = useState<ApiTokenItem[]>([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [expiry, setExpiry] = useState<string>('never')
  const [submitting, setSubmitting] = useState(false)
  const [revokingId, setRevokingId] = useState<number | null>(null)
  const [createdToken, setCreatedToken] = useState<CreatedApiToken | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const loadTokens = useCallback(async () => {
    setLoading(true)
    try {
      const items = await tokenApi.list()
      setTokens(items)
    } catch {
      // Non-blocking on AccountSettingsPage; show inline only if user interacts.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadTokens()
  }, [loadTokens])

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('请先填写令牌名称')
      return
    }
    setSubmitting(true)
    setError('')
    setCopied(false)
    try {
      const expiresInDays = expiry === 'never' ? null : Number(expiry)
      const created = await tokenApi.create(trimmed, expiresInDays)
      setCreatedToken(created)
      setName('')
      setTokens(prev => [
        {
          id: created.id,
          name: created.name,
          token_prefix: created.token_prefix,
          created_at: created.created_at,
          last_used_at: created.last_used_at,
          expires_at: created.expires_at,
        },
        ...prev,
      ])
    } catch (err) {
      setError(apiErrorMessage(err, '生成令牌失败，请稍后重试'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleRevoke = async (id: number) => {
    setRevokingId(id)
    setError('')
    try {
      await tokenApi.revoke(id)
      setTokens(prev => prev.filter(item => item.id !== id))
      if (createdToken?.id === id) {
        setCreatedToken(null)
      }
    } catch (err) {
      setError(apiErrorMessage(err, '撤销令牌失败，请稍后重试'))
    } finally {
      setRevokingId(null)
    }
  }

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://bbtalk.space'

  return (
    <section aria-labelledby="api-tokens-heading" className="settings-panel space-y-5 p-5 sm:p-6">
      <div>
        <h2 id="api-tokens-heading" className="text-lg font-semibold text-gray-900">
          个人访问令牌（API Token）
        </h2>
        <p className="mt-1 text-sm leading-6 text-gray-600">
          用于 Apple 快捷指令、Raycast、浏览器剪藏或脚本通过 Bearer Token 直接写入与读取你的 BBTalk。
        </p>
      </div>

      <form onSubmit={handleCreate} className="space-y-3">
        <Input
          id="api-token-name"
          label="令牌名称"
          placeholder="例如：iOS 快捷指令、Raycast"
          maxLength={80}
          value={name}
          onChange={e => setName(e.target.value)}
          disabled={submitting || disabled}
        />
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[140px] flex-1">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">有效期</span>
            <Select
              placeholder="选择有效期"
              options={EXPIRY_OPTIONS}
              value={expiry}
              onChange={value => setExpiry(String(value))}
              disabled={submitting || disabled}
            />
          </div>
          <Button type="submit" disabled={submitting || disabled} className="min-h-12 whitespace-nowrap">
            {submitting ? '生成中...' : '生成令牌'}
          </Button>
        </div>
      </form>

      {error && (
        <p role="alert" className="status-banner status-banner--danger !p-3.5">
          {error}
        </p>
      )}

      {createdToken && (
        <div
          role="status"
          className="status-banner status-banner--warning space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">令牌已生成（仅显示这一次，请立即保存）</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => void handleCopy(createdToken.token)}
              >
                {copied ? '已复制' : '复制令牌'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setCreatedToken(null)}>
                我已保存
              </Button>
            </div>
          </div>
          <code
            className="block break-all rounded-lg border px-3 py-2 font-mono text-xs select-all"
            style={{
              background: 'var(--color-surface)',
              borderColor: 'var(--color-line-strong)',
              color: 'var(--color-ink)',
            }}
          >
            {createdToken.token}
          </code>
          <details className="text-xs">
            <summary className="cursor-pointer font-medium">查看快捷调用示例（curl）</summary>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-gray-900 p-3 text-gray-100">
{`curl -X POST "${origin}/api/v1/bbtalk" \\
  -H "Authorization: Bearer ${createdToken.token}" \\
  -H "Content-Type: application/json" \\
  -d '{"content":"来自快捷指令的灵感","visibility":"private","tags":["快捷"]}'`}
            </pre>
          </details>
        </div>
      )}

      <div className="space-y-2.5 border-t border-gray-200 pt-4">
        <h3 className="text-sm font-medium text-gray-700">已启用的令牌</h3>
        {loading ? (
          <p className="text-sm text-gray-500">加载令牌列表…</p>
        ) : tokens.length === 0 ? (
          <p className="text-sm text-gray-500">暂无个人访问令牌</p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
            {tokens.map(item => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">{item.name}</span>
                    <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-gray-600">
                      {item.token_prefix}…
                    </code>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    创建于 {formatDate(item.created_at)}
                    {item.last_used_at ? ` · 最近使用 ${formatDate(item.last_used_at)}` : ' · 尚未使用'}
                    {item.expires_at ? ` · 到期 ${formatDate(item.expires_at)}` : ' · 永久有效'}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="danger"
                  disabled={revokingId === item.id}
                  onClick={() => void handleRevoke(item.id)}
                >
                  {revokingId === item.id ? '撤销中...' : '撤销'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
