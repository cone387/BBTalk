import Icon from './ui/Icon'
import React from 'react'
import { usePrivacyMode } from '../hooks/usePrivacyMode'

interface PrivacyCountdownButtonProps {
  timeoutMs: number
  enabled: boolean
  onActivate: () => void
}

/**
 * 独立的防偷窥倒计时按钮组件
 * 将 1s 一次的倒计时 state 更新局限在当前组件内部，彻底消除因倒计时引起的页面级全局重渲染。
 * 移动端顶栏已有快捷锁定按钮，故悬浮倒计时仅在桌面端（lg+）展示，避免与移动端 + 按钮重叠。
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
      className="flex fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 h-10 shrink-0 items-center justify-center gap-2 rounded-full border px-3.5 text-xs font-medium shadow-md backdrop-blur-md transition-transform hover:-translate-y-0.5"
      style={{
        background: 'color-mix(in srgb, var(--color-surface) 92%, transparent)',
        borderColor: 'var(--color-line-strong)',
        color: 'var(--color-ink)',
      }}
      aria-label="立即锁定记录"
      title="点击立即进入防偷窥模式"
    >
      <Icon className="w-3.5 h-3.5 theme-primary-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
