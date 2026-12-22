import { useState, useEffect, useCallback, useRef } from 'react'

/**
 * 防窥模式 Hook
 *
 * 功能：
 * 1. 检测用户活动（鼠标移动、键盘输入、滚动、点击）
 * 2. 长时间不活动后进入防窥模式，模糊显示内容
 * 3. 防窥状态与上次活跃时间持久化到 localStorage，关掉标签页超时后重开也会自动锁定
 * 4. 支持 URL 参数 ?lock=1（如桌面端跳转），在启用防窥时直接锁定并清理该参数
 * 5. 配置超时时长
 * 6. 可选 trackCountdown 倒计时追踪（默认关闭，避免每秒触发所属组件全量重渲染）
 */

interface UsePrivacyModeOptions {
  /** 触发防窥的超时时长（毫秒），默认 5 分钟 */
  timeout?: number
  /** 是否启用防窥模式，默认 true */
  enabled?: boolean
  /** 是否在刷新后恢复防窥状态，默认 true */
  persistOnRefresh?: boolean
  /** 是否追踪每秒倒计时（默认 false，避免每秒触发所属组件全量重渲染） */
  trackCountdown?: boolean
}

interface UsePrivacyModeReturn {
  /** 是否处于防窥模式 */
  isPrivacyMode: boolean
  /** 手动激活防窥模式 */
  activatePrivacy: () => void
  /** 手动解除防窥模式 */
  deactivatePrivacy: () => void
  /** 重置不活动计时器 */
  resetTimer: () => void
  /** 剩余秒数（未启用或已进入防窥模式或未开启 trackCountdown 时为 null） */
  remainingSeconds: number | null
}

const PRIVACY_STATE_KEY = 'bbtalk_privacy_mode'
const PRIVACY_TIMESTAMP_KEY = 'bbtalk_privacy_timestamp'
const LAST_ACTIVITY_KEY = 'bbtalk_last_activity'

function hasLockQueryParam(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return new URLSearchParams(window.location.search).get('lock') === '1'
  } catch {
    return false
  }
}

function stripLockQueryParam(): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return
  try {
    const url = new URL(window.location.href)
    if (url.searchParams.get('lock') !== '1') return
    url.searchParams.delete('lock')
    const next = `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState(window.history.state, '', next)
  } catch {
    // Ignore history errors in restricted contexts.
  }
}

function shouldStartLocked(enabled: boolean, persistOnRefresh: boolean, timeout: number): boolean {
  if (!enabled) return false
  if (hasLockQueryParam()) return true
  if (!persistOnRefresh) return false
  try {
    if (localStorage.getItem(PRIVACY_STATE_KEY) === 'true') return true
    const rawLast = localStorage.getItem(LAST_ACTIVITY_KEY)
    if (rawLast) {
      const last = Number(rawLast)
      if (Number.isFinite(last) && Date.now() - last >= timeout) {
        return true
      }
    }
    return false
  } catch {
    return false
  }
}

export function usePrivacyMode(options: UsePrivacyModeOptions = {}): UsePrivacyModeReturn {
  const {
    timeout = 5 * 60 * 1000, // 默认 5 分钟
    enabled = true,
    persistOnRefresh = true,
    trackCountdown = false,
  } = options

  const initialLocked = shouldStartLocked(enabled, persistOnRefresh, timeout)
  const [isPrivacyMode, setIsPrivacyMode] = useState(initialLocked)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)
  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const countdownRef = useRef<NodeJS.Timeout | null>(null)
  const lastActivityRef = useRef<number>(Date.now())
  const lastPersistedActivityRef = useRef<number>(0)
  const resetTimerRef = useRef<() => void>(() => {})
  const isPrivacyModeRef = useRef(initialLocked)
  const prevEnabledRef = useRef(enabled)

  const persistLastActivity = useCallback((ts: number, force = false) => {
    if (!persistOnRefresh) return
    if (!force && ts - lastPersistedActivityRef.current < 5_000) return
    lastPersistedActivityRef.current = ts
    try {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(ts))
    } catch {
      // Ignore storage quota/private mode errors.
    }
  }, [persistOnRefresh])

  // 初始化：同步 ?lock=1 与超时锁定状态，并清理 URL 中的 lock 参数
  useEffect(() => {
    const justReEnabled = !prevEnabledRef.current && enabled
    prevEnabledRef.current = enabled

    if (hasLockQueryParam()) {
      stripLockQueryParam()
    }
    if (!enabled) {
      setIsPrivacyMode(false)
      isPrivacyModeRef.current = false
      return
    }
    if (justReEnabled && persistOnRefresh) {
      lastActivityRef.current = Date.now()
      persistLastActivity(lastActivityRef.current, true)
    }
    const locked = shouldStartLocked(enabled, persistOnRefresh, timeout)
    if (locked) {
      setIsPrivacyMode(true)
      isPrivacyModeRef.current = true
      if (persistOnRefresh) {
        try {
          localStorage.setItem(PRIVACY_STATE_KEY, 'true')
        } catch { /* ignore */ }
      }
    } else if (persistOnRefresh) {
      setIsPrivacyMode(false)
      isPrivacyModeRef.current = false
      persistLastActivity(Date.now(), true)
    }
  }, [enabled, persistOnRefresh, timeout, persistLastActivity])

  // 激活防窥模式
  const activatePrivacy = useCallback(() => {
    setIsPrivacyMode(true)
    isPrivacyModeRef.current = true

    if (persistOnRefresh) {
      try {
        localStorage.setItem(PRIVACY_STATE_KEY, 'true')
        localStorage.setItem(PRIVACY_TIMESTAMP_KEY, lastActivityRef.current.toString())
      } catch { /* ignore */ }
    }
  }, [persistOnRefresh])

  // 解除防窥模式
  const deactivatePrivacy = useCallback(() => {
    const now = Date.now()
    setIsPrivacyMode(false)
    isPrivacyModeRef.current = false
    lastActivityRef.current = now

    if (persistOnRefresh) {
      try {
        localStorage.removeItem(PRIVACY_STATE_KEY)
        localStorage.removeItem(PRIVACY_TIMESTAMP_KEY)
      } catch { /* ignore */ }
      persistLastActivity(now, true)
    }
  }, [persistOnRefresh, persistLastActivity])

  // 重置不活动计时器
  const resetTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (countdownRef.current) {
      clearInterval(countdownRef.current)
      countdownRef.current = null
    }

    if (isPrivacyMode) {
      deactivatePrivacy()
    }

    const now = Date.now()
    lastActivityRef.current = now
    persistLastActivity(now)

    if (enabled) {
      const timeoutSeconds = Math.floor(timeout / 1000)

      if (trackCountdown) {
        setRemainingSeconds(timeoutSeconds)
        countdownRef.current = setInterval(() => {
          const elapsed = Date.now() - lastActivityRef.current
          const remaining = Math.max(0, Math.floor((timeout - elapsed) / 1000))
          setRemainingSeconds(remaining)

          if (remaining === 0 && countdownRef.current) {
            clearInterval(countdownRef.current)
            setRemainingSeconds(null)
          }
        }, 1000)
      } else {
        setRemainingSeconds(null)
      }

      timerRef.current = setTimeout(() => {
        activatePrivacy()
        setRemainingSeconds(null)
        if (countdownRef.current) {
          clearInterval(countdownRef.current)
        }
      }, timeout)
    } else {
      setRemainingSeconds(null)
    }
  }, [enabled, timeout, isPrivacyMode, trackCountdown, activatePrivacy, deactivatePrivacy, persistLastActivity])

  useEffect(() => {
    resetTimerRef.current = resetTimer
  }, [resetTimer])

  // 监听用户活动事件 + 页面切后台/关闭前保存活跃时间戳
  useEffect(() => {
    if (!enabled) return

    if (!isPrivacyModeRef.current) {
      resetTimerRef.current()
    }

    let debounceTimer: NodeJS.Timeout | null = null
    const handleActivity = () => {
      if (isPrivacyModeRef.current) {
        return
      }
      if (debounceTimer) return
      debounceTimer = setTimeout(() => {
        debounceTimer = null
      }, 100)
      resetTimerRef.current()
    }

    const handleVisibilityOrUnload = () => {
      if (!isPrivacyModeRef.current) {
        persistLastActivity(lastActivityRef.current, true)
      }
    }

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click']
    events.forEach((event) => {
      window.addEventListener(event, handleActivity, { passive: true })
    })
    window.addEventListener('pagehide', handleVisibilityOrUnload)
    document.addEventListener('visibilitychange', handleVisibilityOrUnload)

    return () => {
      events.forEach((event) => {
        window.removeEventListener(event, handleActivity)
      })
      window.removeEventListener('pagehide', handleVisibilityOrUnload)
      document.removeEventListener('visibilitychange', handleVisibilityOrUnload)
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (countdownRef.current) {
        clearInterval(countdownRef.current)
        countdownRef.current = null
      }
      if (debounceTimer) {
        clearTimeout(debounceTimer)
      }
    }
  }, [enabled, persistLastActivity])

  useEffect(() => {
    if (enabled && !isPrivacyMode) {
      resetTimerRef.current()
    }
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (countdownRef.current) {
        clearInterval(countdownRef.current)
        countdownRef.current = null
      }
    }
  }, [timeout, enabled, isPrivacyMode])

  return {
    isPrivacyMode,
    activatePrivacy,
    deactivatePrivacy,
    resetTimer,
    remainingSeconds,
  }
}
