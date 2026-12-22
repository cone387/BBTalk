import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from './ui/Button'
import Icon from './ui/Icon'
import { reviewApi } from '../services/api/reviewApi'
import type { BBTalk } from '../types'

function formatRecordDate(iso: string): string {
  try {
    const d = new Date(iso)
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
  } catch {
    return iso
  }
}

function yearsAgoLabel(iso: string): string {
  const year = new Date(iso).getFullYear()
  const diff = new Date().getFullYear() - year
  return diff > 0 ? `${diff} 年前` : '往年'
}

export default function MemoryReviewPanel() {
  const navigate = useNavigate()
  const [onThisDay, setOnThisDay] = useState<BBTalk[]>([])
  const [loadingOtd, setLoadingOtd] = useState(true)

  const [randomItem, setRandomItem] = useState<BBTalk | null>(null)
  const [randomTotal, setRandomTotal] = useState(0)
  const [loadingRandom, setLoadingRandom] = useState(true)

  useEffect(() => {
    let active = true
    void reviewApi
      .getOnThisDay()
      .then(res => {
        if (active) setOnThisDay(res.items)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingOtd(false)
      })

    void reviewApi
      .getRandom()
      .then(res => {
        if (active) {
          setRandomItem(res.items[0] ?? null)
          setRandomTotal(res.total)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingRandom(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleShuffle = useCallback(async () => {
    setLoadingRandom(true)
    try {
      const res = await reviewApi.getRandom(randomItem?.id)
      setRandomItem(res.items[0] ?? null)
      setRandomTotal(res.total)
    } catch {
      // keep previous item on error
    } finally {
      setLoadingRandom(false)
    }
  }, [randomItem?.id])

  return (
    <div className="space-y-4">
      {/* 那年今日 */}
      <section aria-label="那年今日" className="app-surface p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4 theme-primary-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </Icon>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>
              那年今日
            </h2>
          </div>
          {!loadingOtd && onThisDay.length > 0 && (
            <span className="text-xs" style={{ color: 'var(--color-muted)' }}>
              {onThisDay.length} 条
            </span>
          )}
        </div>

        {loadingOtd ? (
          <p className="text-xs" style={{ color: 'var(--color-muted)' }}>正在翻找往年记录…</p>
        ) : onThisDay.length === 0 ? (
          <p className="text-xs leading-5" style={{ color: 'var(--color-muted)' }}>
            往年的今天还没有留下记录，今天写下一条，明年今日就能遇见。
          </p>
        ) : (
          <ul className="space-y-2.5">
            {onThisDay.slice(0, 3).map(item => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/detail/${item.id}`)}
                  className="w-full rounded-xl border p-3 text-left transition-colors hover:border-blue-300"
                  style={{ borderColor: 'var(--color-line-subtle)', background: 'var(--color-subtle)' }}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="rounded-full px-2 py-0.5 text-[11px] font-medium theme-primary-soft">
                      {yearsAgoLabel(item.createdAt)}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--color-faint)' }}>
                      {formatRecordDate(item.createdAt)}
                    </span>
                  </div>
                  <p className="line-clamp-3 whitespace-pre-wrap text-xs leading-5" style={{ color: 'var(--color-ink)' }}>
                    {item.content || '（无文字内容）'}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 随机漫步 */}
      <section aria-label="随机漫步" className="app-surface p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4 theme-primary-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </Icon>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>
              随机漫步
            </h2>
          </div>
          {randomTotal > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="small"
              disabled={loadingRandom}
              onClick={() => void handleShuffle()}
            >
              {loadingRandom ? '抽取中…' : '换一条'}
            </Button>
          )}
        </div>

        {loadingRandom && !randomItem ? (
          <p className="text-xs" style={{ color: 'var(--color-muted)' }}>正在随机挑选一条回忆…</p>
        ) : !randomItem ? (
          <p className="text-xs leading-5" style={{ color: 'var(--color-muted)' }}>
            还没有历史记录，写下第一条后就能在这里随机重温。
          </p>
        ) : (
          <button
            type="button"
            onClick={() => navigate(`/detail/${randomItem.id}`)}
            className="w-full rounded-xl border p-3 text-left transition-colors hover:border-blue-300"
            style={{ borderColor: 'var(--color-line-subtle)', background: 'var(--color-subtle)' }}
          >
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px]" style={{ color: 'var(--color-faint)' }}>
                {formatRecordDate(randomItem.createdAt)}
              </span>
              {randomItem.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {randomItem.tags.slice(0, 3).map(tag => (
                    <span
                      key={tag.id}
                      className="rounded-full px-2 py-0.5 text-[10px]"
                      style={{ background: 'var(--color-surface)', color: 'var(--color-muted)' }}
                    >
                      #{tag.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <p className="line-clamp-4 whitespace-pre-wrap text-xs leading-5" style={{ color: 'var(--color-ink)' }}>
              {randomItem.content || '（无文字内容）'}
            </p>
          </button>
        )}
      </section>
    </div>
  )
}
