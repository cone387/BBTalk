import { useState } from 'react'
import { logout } from '../services/auth'

interface DemoBannerProps {
  onQuickLock?: () => void
}

export default function DemoBanner({ onQuickLock }: DemoBannerProps) {
  const [exiting, setExiting] = useState(false)

  const handleExit = async () => {
    if (exiting) return
    setExiting(true)
    try {
      await logout({ rememberEmail: false, redirectTo: '/login' })
    } finally {
      setExiting(false)
    }
  }

  return (
    <aside
      aria-label="演示模式提示"
      data-testid="demo-mode-banner"
      className="status-banner status-banner--warning mb-4 flex flex-wrap items-center justify-between gap-3 !px-4 !py-3 text-xs sm:text-sm"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
          style={{
            background: 'var(--color-surface)',
            color: 'var(--color-ink)',
            border: '1px solid var(--color-line-strong)',
          }}
        >
          Demo 体验模式
        </span>
        <span className="leading-5">
          公共体验账号，数据定期重置，请勿写入个人隐私。
        </span>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {onQuickLock && (
          <button
            type="button"
            onClick={onQuickLock}
            className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-medium transition-colors hover:bg-[var(--color-hover)]"
            style={{
              background: 'var(--color-surface)',
              color: 'var(--color-ink)',
              border: '1px solid var(--color-line-strong)',
            }}
          >
            体验防偷窥锁屏
          </button>
        )}
        <button
          type="button"
          disabled={exiting}
          onClick={() => void handleExit()}
          className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-medium transition-colors hover:underline disabled:opacity-50"
          style={{ color: 'var(--color-ink)' }}
        >
          {exiting ? '退出中...' : '退出体验'}
        </button>
      </div>
    </aside>
  )
}
