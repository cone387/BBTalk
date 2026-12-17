import Icon from './ui/Icon'
import React from 'react'
import { usePrivacyMode } from '../hooks/usePrivacyMode'

interface PrivacyCountdownButtonProps {
  timeoutMs: number
  enabled: boolean
  onActivate: () => void
}

/**
 * 独立的防偷窥倒计时按钮组件（仅桌面端右下角克制显示；窄屏移动端顶栏已有一键锁屏，避免与底部 + 悬浮按钮重叠）
 */
export default React.memo(function PrivacyCountdownButton({
  timeoutMs,
  enabled,
  onActivate,
}: PrivacyCountdownButtonProps) {
  const { remainingSeconds } = usePrivacyMode({
    timeout: timeoutMs,
    enabled,
    persistOnRefresh: false,
    trackCountdown: true,
  })

  if (!enabled || remainingSeconds === null) {
    return null
  }

  return (
    <button
      type="button"
      onClick={onActivate}
      className="hidden lg:inline-flex fixed bottom-6 right-6 z-40 min-h-10 shrink-0 items-center justify-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium backdrop-blur-md transition-all hover:scale-[1.02]"
      style={{
        background: 'color-mix(in srgb, var(--color-surface) 88%, transparent)',
        borderColor: 'var(--color-line-strong)',
        color: 'var(--color-ink-secondary)',
        boxShadow: 'var(--shadow-composer)',
      }}
      aria-label="立即锁定记录"
      title="点击立即进入防偷窥模式"
    >
      <Icon className="w-3.5 h-3.5" style={{ color: 'var(--color-primary)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </Icon>
      <span className="tabular-nums">
        {remainingSeconds >= 60
          ? `${Math.floor(remainingSeconds / 60)}:${(remainingSeconds % 60).toString().padStart(2, '0')}`
          : `${remainingSeconds}s`}
      </span>
    </button>
  )
})
