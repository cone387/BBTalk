import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import WorkspaceSidebar from '../components/layout/WorkspaceSidebar'
import BBTalkEditor from '../components/BBTalkEditor'
import BBTalkItem from '../components/BBTalkItem'
import ImagePreview from '../components/ImagePreview'
import MemoryReviewPanel from '../components/MemoryReviewPanel'
import SkeletonCard from '../components/SkeletonCard'
import Button from '../components/ui/Button'
import Icon from '../components/ui/Icon'
import { bbtalkApi } from '../services/api'
import { useActionFeedback } from '../hooks/useActionFeedback'
import { usePrivacyEnabled } from '../hooks/usePrivacyEnabled'
import { usePrivacyMode } from '../hooks/usePrivacyMode'
import { getPublicSetting } from '../config'
import type { Attachment, BBTalk } from '../types'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

function formatDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function formatReadableDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return dateKey
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()]
  return `${y}年${m}月${d}日 · 周${weekday}`
}

function pickDefaultDate(counts: Record<string, number>, year: number, monthIndex: number): string | null {
  const recorded = Object.keys(counts).filter(k => (counts[k] ?? 0) > 0).sort()
  if (recorded.length === 0) return null
  const now = new Date()
  if (now.getFullYear() === year && now.getMonth() === monthIndex) {
    const todayKey = formatDateKey(year, monthIndex, now.getDate())
    if ((counts[todayKey] ?? 0) > 0) return todayKey
  }
  return recorded[recorded.length - 1] ?? null
}

function buildWeeks(year: number, monthIndex: number): Array<Array<number | null>> {
  const firstDay = new Date(year, monthIndex, 1).getDay()
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const cells: Array<number | null> = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  return Array.from({ length: Math.ceil(cells.length / 7) }, (_, row) =>
    Array.from({ length: 7 }, (_, col) => cells[row * 7 + col] ?? null)
  )
}

function heatStyle(count: number, selected: boolean): React.CSSProperties {
  if (selected) {
    return { background: 'var(--color-primary)', color: '#ffffff' }
  }
  if (count <= 0) {
    return { color: 'var(--color-ink-secondary)' }
  }
  if (count <= 2) {
    return {
      background: 'color-mix(in srgb, var(--color-primary) 14%, transparent)',
      color: 'var(--color-primary-text)',
    }
  }
  if (count <= 5) {
    return {
      background: 'color-mix(in srgb, var(--color-primary) 28%, transparent)',
      color: 'var(--color-primary-text)',
    }
  }
  return {
    background: 'color-mix(in srgb, var(--color-primary) 46%, transparent)',
    color: 'var(--color-ink)',
  }
}

export default function CalendarPage() {
  const navigate = useNavigate()
  const feedback = useActionFeedback()
  const [privacyEnabled] = usePrivacyEnabled()
  const privacyTimeoutMs = (() => {
    const saved = localStorage.getItem('privacy_timeout_minutes')
    const mins = saved ? parseInt(saved, 10) : parseInt(getPublicSetting('VITE_PRIVACY_TIMEOUT_MINUTES') || '5', 10)
    return mins * 60 * 1000
  })()
  const { isPrivacyMode } = usePrivacyMode({
    timeout: privacyTimeoutMs,
    enabled: privacyEnabled,
    persistOnRefresh: true,
    trackCountdown: false,
  })
  useEffect(() => {
    if (isPrivacyMode) navigate('/locked', { replace: true })
  }, [isPrivacyMode, navigate])
  const today = useMemo(() => new Date(), [])
  const todayKey = formatDateKey(today.getFullYear(), today.getMonth(), today.getDate())

  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loadingCounts, setLoadingCounts] = useState(true)
  const [countsError, setCountsError] = useState(false)

  const [selectedDate, setSelectedDate] = useState<string | null>(todayKey)
  const [records, setRecords] = useState<BBTalk[]>([])
  const [editingRecord, setEditingRecord] = useState<BBTalk | null>(null)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [loadingRecords, setLoadingRecords] = useState(false)
  const [recordsError, setRecordsError] = useState(false)
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string; images?: { src: string; alt: string }[] } | null>(null)
  const [copyTip, setCopyTip] = useState(false)

  const year = month.getFullYear()
  const monthIndex = month.getMonth()
  const isCurrentMonth = year === today.getFullYear() && monthIndex === today.getMonth()

  const loadMonthCounts = useCallback(async () => {
    setLoadingCounts(true)
    setCountsError(false)
    try {
      const data = await bbtalkApi.getDateCounts({ year, month: monthIndex + 1 })
      const next = Object.fromEntries(data.map(item => [item.date, item.count]))
      setCounts(next)
      const fallback = pickDefaultDate(next, year, monthIndex)
      setSelectedDate(prev => {
        if (prev && prev.startsWith(`${year}-${String(monthIndex + 1).padStart(2, '0')}-`) && (next[prev] ?? 0) > 0) {
          return prev
        }
        return fallback ?? (isCurrentMonth ? todayKey : null)
      })
    } catch {
      setCountsError(true)
      setCounts({})
    } finally {
      setLoadingCounts(false)
    }
  }, [year, monthIndex, isCurrentMonth, todayKey])

  useEffect(() => {
    void loadMonthCounts()
  }, [loadMonthCounts])

  const loadDayRecords = useCallback(async (dateKey: string | null) => {
    if (!dateKey) {
      setRecords([])
      return
    }
    setLoadingRecords(true)
    setRecordsError(false)
    try {
      const page = await bbtalkApi.getBBTalks({
        created_date_from: dateKey,
        created_date_to: dateKey,
      })
      setRecords(page.items)
    } catch {
      setRecordsError(true)
      setRecords([])
    } finally {
      setLoadingRecords(false)
    }
  }, [])

  useEffect(() => {
    void loadDayRecords(selectedDate)
  }, [selectedDate, loadDayRecords])

  const weeks = useMemo(() => buildWeeks(year, monthIndex), [year, monthIndex])
  const monthTotal = useMemo(() => Object.values(counts).reduce((sum, n) => sum + n, 0), [counts])
  const activeDays = useMemo(() => Object.values(counts).filter(n => n > 0).length, [counts])

  const shiftMonth = (delta: number) => {
    setMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
  }

  const goToday = () => {
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1))
    setSelectedDate(todayKey)
  }

  const handleTogglePin = async (record: BBTalk) => {
    try {
      const updated = await bbtalkApi.updateBBTalk(record.id, { isPinned: !record.isPinned }, record.updatedAt)
      setRecords(prev => prev.map(item => (item.id === updated.id ? updated : item)))
    } catch {
      feedback.report('置顶状态更新失败，请稍后重试')
    }
  }

  const handleDelete = (record: BBTalk) => {
    feedback.confirm({
      title: '删除记录',
      message: '确定删除这条碎碎念？删除后无法恢复。',
      confirmLabel: '确认删除',
      action: async () => {
        await bbtalkApi.deleteBBTalk(record.id)
        setRecords(prev => prev.filter(item => item.id !== record.id))
        void loadMonthCounts()
      },
    })
  }

  const handleShareSuccess = () => {
    setCopyTip(true)
    window.setTimeout(() => setCopyTip(false), 2000)
  }

  const handleSaveEdit = async (
    target: BBTalk,
    data: {
      content: string
      expectedUpdatedAt?: string
      tags: string[]
      attachments: Attachment[]
      visibility: 'public' | 'private' | 'friends'
    },
  ) => {
    setIsSavingEdit(true)
    try {
      const tagObjects = data.tags.map(tagName => ({
        id: '',
        name: tagName,
        color: '',
        sortOrder: 0,
        createdAt: '',
        updatedAt: '',
        isDeleted: false,
      }))
      const updated = await bbtalkApi.updateBBTalk(
        target.id,
        {
          content: data.content,
          tags: tagObjects,
          visibility: data.visibility,
          attachments: data.attachments,
        },
        data.expectedUpdatedAt ?? target.updatedAt,
      )
      setRecords(prev => prev.map(item => (item.id === updated.id ? updated : item)))
      setEditingRecord(null)
    } finally {
      setIsSavingEdit(false)
    }
  }

  return (
    <div className="app-page workspace-layout pb-mobile-nav">
      <WorkspaceSidebar active="/calendar" />
      <div className="workspace-content">
        <header className="workspace-topbar lg:hidden">
          <span className="text-sm font-semibold tracking-tight" style={{ color: 'var(--color-ink)' }}>BBTalk</span>
          {!isCurrentMonth && (
            <Button variant="ghost" size="small" onClick={goToday}>回到今天</Button>
          )}
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-8 lg:py-10">
          {feedback.feedback}
          <div className="page-heading !mb-5 lg:!mb-8">
            <div>
              <h1>日历回顾</h1>
              <p>按日期翻看曾经写下的碎碎念，留住每一个平凡而闪光的瞬间。</p>
            </div>
            {!isCurrentMonth && (
              <Button variant="secondary" className="hidden lg:inline-flex" onClick={goToday}>回到今天</Button>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
            {/* 月历卡片 */}
            <div className="space-y-4 lg:sticky lg:top-8">
            <section aria-label="月份日历" className="app-surface p-5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="上一个月"
                  className="app-icon-button !min-h-9 !min-w-9"
                >
                  <Icon name="chevronLeft" className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" />
                </button>
                <div className="text-center">
                  <h2 className="text-base font-semibold" style={{ color: 'var(--color-ink)' }}>
                    {year} 年 {monthIndex + 1} 月
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="下一个月"
                  className="app-icon-button !min-h-9 !min-w-9"
                >
                  <Icon name="chevronRight" className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" />
                </button>
              </div>

              {/* 本月统计 */}
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-lg px-3 py-2.5" style={{ background: 'var(--color-subtle)' }}>
                  <p className="text-xs" style={{ color: 'var(--color-muted)' }}>本月记录</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>
                    {loadingCounts ? '…' : `${monthTotal} 条`}
                  </p>
                </div>
                <div className="rounded-lg px-3 py-2.5" style={{ background: 'var(--color-subtle)' }}>
                  <p className="text-xs" style={{ color: 'var(--color-muted)' }}>记录天数</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>
                    {loadingCounts ? '…' : `${activeDays} 天`}
                  </p>
                </div>
              </div>

              {/* 星期标题 */}
              <div className="mt-5 grid grid-cols-7 gap-1 text-center text-xs font-medium" style={{ color: 'var(--color-faint)' }}>
                {WEEKDAYS.map(day => <div key={day} className="py-1">{day}</div>)}
              </div>

              {/* 日期网格 */}
              {countsError ? (
                <div className="mt-4 rounded-lg p-4 text-center text-sm" style={{ background: 'var(--color-subtle)', color: 'var(--color-muted)' }}>
                  <p>月历加载失败</p>
                  <Button variant="ghost" size="small" className="mt-2" onClick={() => void loadMonthCounts()}>重试</Button>
                </div>
              ) : (
                <div className="mt-1.5 space-y-1.5">
                  {weeks.map((week, rowIdx) => (
                    <div key={rowIdx} className="grid grid-cols-7 gap-1.5">
                      {week.map((day, colIdx) => {
                        if (!day) return <div key={colIdx} className="aspect-square" />
                        const key = formatDateKey(year, monthIndex, day)
                        const count = counts[key] ?? 0
                        const isSelected = selectedDate === key
                        const isToday = key === todayKey
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setSelectedDate(key)}
                            aria-pressed={isSelected}
                            aria-label={`${year}年${monthIndex + 1}月${day}日，${count} 条记录`}
                            className={`calendar-day-btn ${count === 0 && !isSelected ? 'calendar-day-btn--empty' : ''}`}
                            style={{
                              ...heatStyle(count, isSelected),
                              boxShadow: isToday && !isSelected ? 'inset 0 0 0 1.5px var(--color-primary)' : undefined,
                            }}
                          >
                            <span className="tabular-nums leading-none">{day}</span>
                            {count > 0 && (
                              <span
                                className="mt-1 h-1.5 w-1.5 rounded-full"
                                style={{ background: isSelected ? '#ffffff' : 'var(--color-primary)' }}
                              />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              )}

              {/* 热力图例 */}
              <div className="mt-4 flex items-center justify-end gap-1.5 text-[11px]" style={{ color: 'var(--color-faint)' }}>
                <span>少</span>
                {[0, 1, 3, 6].map(level => (
                  <span
                    key={level}
                    className="h-2.5 w-2.5 rounded-[3px] border"
                    style={{
                      borderColor: 'var(--color-line)',
                      ...(level === 0 ? { background: 'var(--color-subtle)' } : heatStyle(level, false)),
                    }}
                  />
                ))}
                <span>多</span>
              </div>
            </section>
            <MemoryReviewPanel />
            </div>

            {/* 当日记录列表 */}
            <section aria-label="当日记录" className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <h2 className="text-base font-semibold" style={{ color: 'var(--color-ink)' }}>
                  {selectedDate ? formatReadableDate(selectedDate) : '选择一天查看记录'}
                </h2>
                {selectedDate && !loadingRecords && (
                  <span className="text-xs" style={{ color: 'var(--color-muted)' }}>
                    共 {records.length} 条
                  </span>
                )}
              </div>

              {loadingRecords ? (
                <div className="space-y-4">
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              ) : recordsError ? (
                <div className="app-surface p-8 text-center">
                  <p className="text-sm" style={{ color: 'var(--color-muted)' }}>加载当日记录失败</p>
                  <Button variant="secondary" size="small" className="mt-3" onClick={() => void loadDayRecords(selectedDate)}>
                    重试
                  </Button>
                </div>
              ) : !selectedDate || records.length === 0 ? (
                <div className="app-surface px-6 py-12 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl" style={{ background: 'var(--color-subtle)', color: 'var(--color-faint)' }}>
                    <Icon className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </Icon>
                  </div>
                  <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>这一天还没有记录</p>
                  <p className="mt-1.5 text-sm" style={{ color: 'var(--color-muted)' }}>
                    点击带有高亮圆点的日期，回看当天写下的碎碎念。
                  </p>
                  <Button variant="primary" size="small" className="mt-4" onClick={() => navigate('/')}>
                    去写一条
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {records.map(record => (
                    editingRecord?.id === record.id ? (
                      <div key={record.id} data-record-id={record.id} className="feed-surface rounded-2xl p-4 sm:p-6">
                        <BBTalkEditor
                          editing={editingRecord}
                          isPublishing={isSavingEdit}
                          onPublish={data => handleSaveEdit(record, data)}
                          onCancelEdit={() => setEditingRecord(null)}
                        />
                      </div>
                    ) : (
                      <BBTalkItem
                        key={record.id}
                        bbtalk={record}
                        onTogglePin={handleTogglePin}
                        onEdit={setEditingRecord}
                        onDelete={handleDelete}
                        onPreviewImage={setPreviewImage}
                        onShareSuccess={handleShareSuccess}
                      />
                    )
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>

      {/* 复制成功提示 */}
      {copyTip && (
        <div role="status" aria-live="polite" className="fixed top-20 left-1/2 z-50 animate-fade-in">
          <div
            className="flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-medium shadow-lg"
            style={{
              background: 'var(--color-surface)',
              borderColor: 'var(--color-success-border)',
              color: 'var(--color-success-text)',
            }}
          >
            <Icon className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </Icon>
            链接已复制
          </div>
        </div>
      )}

      {/* 图片预览 */}
      {previewImage && (
        <ImagePreview
          src={previewImage.src}
          alt={previewImage.alt}
          images={previewImage.images}
          onClose={() => setPreviewImage(null)}
        />
      )}

      {/* 移动端底部导航栏（与 Feed 页保持 4 Tab 结构一致，避免切换时重心跳动） */}
      <div
        role="navigation"
        aria-label="移动导航"
        className="lg:hidden fixed bottom-0 left-0 right-0 border-t z-50 safe-area-pb"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-line)' }}
      >
        <div className="flex items-center h-14 max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex flex-col items-center justify-center flex-1 h-full min-w-0"
            style={{ color: 'var(--color-muted)' }}
          >
            <Icon className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </Icon>
            <span className="text-xs mt-0.5">记录</span>
          </button>

          <button
            type="button"
            aria-current="page"
            onClick={goToday}
            className="flex flex-col items-center justify-center flex-1 h-full min-w-0 theme-primary-text"
          >
            <Icon className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </Icon>
            <span className="text-xs mt-0.5 font-medium">日历</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/settings/tags')}
            className="flex flex-col items-center justify-center flex-1 h-full min-w-0"
            style={{ color: 'var(--color-muted)' }}
          >
            <Icon className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
            </Icon>
            <span className="text-xs mt-0.5">标签</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="flex flex-col items-center justify-center flex-1 h-full min-w-0"
            style={{ color: 'var(--color-muted)' }}
          >
            <Icon className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </Icon>
            <span className="text-xs mt-0.5">我的</span>
          </button>
        </div>
      </div>
    </div>
  )
}
