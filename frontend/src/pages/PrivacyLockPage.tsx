import Icon from '../components/ui/Icon'
import { BrandMark } from '../components/AppBrand'
import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppDispatch } from '../store/hooks'
import { createBBTalkAsync } from '../store/slices/bbtalkSlice'
import { verifyPassword, getCurrentUser, loginAsDemo } from '../services/auth'
import BBTalkEditor from '../components/BBTalkEditor'
import type { BBTalkFormData } from '../types'

/**
 * 防窥锁定页面
 * 
 * 当用户长时间无操作进入防窥模式时显示此页面
 * 需要输入密码或生物识别验证后才能返回主页
 * 
 * 支持：
 * - 密码验证
 * - 生物识别（Face ID / Touch ID / 指纹）
 * - 移动端响应式布局
 */

const PRIVACY_STATE_KEY = 'bbtalk_privacy_mode'

function unlockDestination() {
  const next = new URLSearchParams(window.location.search).get('next')
  return next?.startsWith('/desktop/authorize?') ? next : '/'
}

export default function PrivacyLockPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const [password, setPassword] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isBiometricSupported, setIsBiometricSupported] = useState(false)
  const [isBiometricVerifying, setIsBiometricVerifying] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [publishSuccess, setPublishSuccess] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const biometricAttempted = useRef(false)
  
  // 检测是否是移动端
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 640)
    }
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])
  
  // 检查是否处于已登录防窥模式：未登录或会话已失效时清理锁定态并跳转登录页，未锁定则返回首页
  useEffect(() => {
    const isLocked = localStorage.getItem(PRIVACY_STATE_KEY) === 'true'
    if (!getCurrentUser()) {
      localStorage.removeItem(PRIVACY_STATE_KEY)
      localStorage.removeItem('bbtalk_privacy_timestamp')
      navigate('/login', { replace: true })
      return
    }
    if (!isLocked) {
      navigate(unlockDestination(), { replace: true })
    }
  }, [navigate])
  
  // 检测是否支持 WebAuthn 生物识别
  useEffect(() => {
    const checkBiometricSupport = async () => {
      if (window.PublicKeyCredential) {
        try {
          const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
          setIsBiometricSupported(available)
        } catch {
          setIsBiometricSupported(false)
        }
      }
    }
    checkBiometricSupport()
  }, [])
  
  // 解锁成功
  const handleUnlock = () => {
    // 清除防窥状态、刷新最后活跃时间，并标记当前标签页会话已主动解锁
    localStorage.removeItem(PRIVACY_STATE_KEY)
    localStorage.removeItem('bbtalk_privacy_timestamp')
    localStorage.setItem('bbtalk_last_activity', String(Date.now()))
    try { sessionStorage.setItem('bbtalk_privacy_unlocked_session', '1') } catch { /* ignore */ }
    // 跳转回首页
    navigate(unlockDestination(), { replace: true })
  }

  // 会话失效时允许清除本地锁定态并返回登录页
  const handleReturnToLogin = () => {
    localStorage.removeItem(PRIVACY_STATE_KEY)
    localStorage.removeItem('bbtalk_privacy_timestamp')
    navigate('/login', { replace: true })
  }

  const currentUser = getCurrentUser()
  const hasSessionUser = Boolean(currentUser)
  const isDemoUser = Boolean(currentUser?.is_demo)
  const needsReauth = !hasSessionUser || Boolean(error && /未登录|已过期/.test(error))

  // Demo 账号免密一键解锁（便于体验防偷窥锁屏与锁定态速记闭环）
  const handleDemoUnlock = async () => {
    setIsVerifying(true)
    setError(null)
    try {
      const result = await loginAsDemo()
      if (result.success) {
        handleUnlock()
      } else if (result.error && /未登录|已过期/.test(result.error)) {
        handleReturnToLogin()
      } else {
        setError(result.error || '体验账号解锁失败，请重试')
      }
    } catch {
      setError('解锁失败，请重试')
    } finally {
      setIsVerifying(false)
    }
  }
  
  // 密码验证解锁
  const handlePasswordUnlock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password.trim()) {
      setError('请输入密码')
      return
    }
    
    setIsVerifying(true)
    setError(null)
    
    try {
      const result = await verifyPassword(password)
      if (result.success) {
        setPassword('')
        handleUnlock()
      } else if (result.error && /未登录|已过期/.test(result.error)) {
        handleReturnToLogin()
      } else {
        const msg = result.error === '邮箱或密码错误' ? '解锁密码错误' : (result.error || '密码错误')
        setError(msg)
      }
    } catch {
      setError('验证失败，请重试')
    } finally {
      setIsVerifying(false)
    }
  }
  
  // 生物识别解锁 - 优化移动端 Face ID 支持
  const handleBiometricUnlock = async () => {
    if (!isBiometricSupported) return
    
    setIsBiometricVerifying(true)
    setError(null)
    biometricAttempted.current = true
    
    try {
      const user = getCurrentUser()
      if (!user) {
        handleReturnToLogin()
        return
      }
      
      const challenge = new Uint8Array(32)
      crypto.getRandomValues(challenge)
      
      // 对于防窥模式解锁，我们直接创建一个临时凭证来验证用户身份
      // 这样可以在移动端触发 Face ID / Touch ID 验证
      // 而不需要事先注册凭证
      const createOptions: PublicKeyCredentialCreationOptions = {
        challenge,
        rp: {
          name: 'BBTalk',
          id: window.location.hostname,
        },
        user: {
          id: new TextEncoder().encode(`${user.id}_${Date.now()}`),
          name: user.email || String(user.id),
          displayName: user.display_name || user.email || 'user',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },   // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform', // 只使用平台验证器（Face ID/Touch ID/指纹）
          userVerification: 'required',        // 必须用户验证
          residentKey: 'discouraged',          // 不需要存储凭证
        },
        timeout: 60000,
        attestation: 'none', // 不需要证明
      }
      
      // 创建凭证时会触发生物识别验证
      const credential = await navigator.credentials.create({
        publicKey: createOptions,
      })
      
      if (credential) {
        // 生物识别验证成功
        handleUnlock()
      } else {
        setError('生物识别验证失败')
      }
    } catch (err: any) {
      console.error('[Biometric] 验证失败:', err.name, err.message)
      
      if (err.name === 'NotAllowedError') {
        setError('验证已取消')
      } else if (err.name === 'SecurityError') {
        setError('安全错误，请使用密码解锁')
      } else if (err.name === 'NotSupportedError') {
        setError('设备不支持生物识别')
        setIsBiometricSupported(false)
      } else {
        setError('验证失败，请使用密码解锁')
      }
    } finally {
      setIsBiometricVerifying(false)
    }
  }
  
  // 移动端自动弹出生物识别（页面加载后）
  useEffect(() => {
    if (isMobile && isBiometricSupported && !biometricAttempted.current) {
      // 延迟一点执行，确保页面已完全渲染
      const timer = setTimeout(() => {
        handleBiometricUnlock()
      }, 500)
      return () => clearTimeout(timer)
    }
  }, [isMobile, isBiometricSupported])
  
  // 发布 BBTalk
  const handlePublish = async (data: BBTalkFormData) => {
    setIsPublishing(true)
    try {
      await dispatch(createBBTalkAsync(data)).unwrap()
      setPublishSuccess(true)
      setTimeout(() => setPublishSuccess(false), 3000)
    } catch (err) {
      console.error('发布失败:', err)
      throw err
    } finally {
      setIsPublishing(false)
    }
  }
  
  return (
    <main className="app-page min-h-full flex flex-col items-center justify-center px-5 py-10 gap-5">
      {/* 极简状态锚点 */}
      <header className="w-full max-w-xl flex items-center gap-3 px-1">
        <BrandMark className="w-9 h-9 shrink-0" gradientId="privacy-lock-coral" />
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight" style={{ color: 'var(--color-ink)' }}>
            记录已锁定
          </h1>
          <p className="text-xs leading-5" style={{ color: 'var(--color-muted)' }}>
            历史内容已隐藏，可直接速记发布或解锁查看全部
          </p>
        </div>
      </header>

      {/* BBTalk 编辑器 */}
      <div className="w-full max-w-xl">
        <BBTalkEditor 
          onPublish={handlePublish} 
          isPublishing={isPublishing}
        />
        {publishSuccess && (
          <div role="status" className="mt-3 flex items-center justify-center">
            <span className="status-badge status-badge--success gap-1.5 px-3 py-1 text-sm">
              <Icon className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </Icon>
              发布成功
            </span>
          </div>
        )}
      </div>
      
      {/* 解锁卡片 - 响应式布局 */}
      <div className="app-surface p-5 sm:p-6 w-full max-w-xl">
        {/* 移动端垂直布局，桌面端水平布局 */}
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
          {/* 锁图标 - 移动端居中显示 */}
          <div className="flex-shrink-0">
            <div className="w-14 h-14 sm:w-12 sm:h-12 bg-gray-100 rounded-full flex items-center justify-center">
              <Icon
                className="w-7 h-7 sm:w-6 sm:h-6 text-gray-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </Icon>
            </div>
          </div>
          
          {/* 解锁表单区域 */}
          <div className="flex-1 w-full">
            {isDemoUser ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="text-center sm:text-left">
                  <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
                    演示模式防窥锁定体验
                  </p>
                  <p className="mt-0.5 text-xs leading-5" style={{ color: 'var(--color-muted)' }}>
                    可在上方直接速记发布，再点击一键解锁查看全部记录
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDemoUnlock()}
                  disabled={isVerifying}
                  data-testid="demo-unlock-button"
                  className="app-button app-button--primary shrink-0 whitespace-nowrap"
                >
                  {isVerifying ? '解锁中...' : '一键解锁体验'}
                </button>
              </div>
            ) : (
              <>
            {/* 移动端：优先显示生物识别按钮 */}
            {isMobile && isBiometricSupported && (
              <button
                type="button"
                onClick={handleBiometricUnlock}
                disabled={isBiometricVerifying}
                className="app-button app-button--primary w-full mb-3"
              >
                {isBiometricVerifying ? (
                  <>
                    <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>验证中...</span>
                  </>
                ) : (
                  <>
                    {/* Face ID 图标 */}
                    <Icon className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <rect x="4" y="4" width="16" height="16" rx="3" />
                      <circle cx="9" cy="10" r="1" fill="currentColor" />
                      <circle cx="15" cy="10" r="1" fill="currentColor" />
                      <path d="M9 15c1.5 1.5 4.5 1.5 6 0" strokeLinecap="round" />
                    </Icon>
                    <span>面容/指纹解锁</span>
                  </>
                )}
              </button>
            )}
            
            {/* 移动端分隔线 */}
            {isMobile && isBiometricSupported && (
              <div className="flex items-center gap-3 mb-3">
                <div className="flex-1 h-px bg-gray-200"></div>
                <span className="text-xs text-gray-600">或使用密码</span>
                <div className="flex-1 h-px bg-gray-200"></div>
              </div>
            )}
            
            {/* 密码表单 */}
            <form onSubmit={handlePasswordUnlock} className="flex flex-col sm:flex-row gap-2 sm:gap-3">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isMobile ? '输入密码' : '请输入密码以继续'}
                aria-label="解锁密码" autoComplete="current-password" className="app-input flex-1 min-w-0"
                disabled={isVerifying}
                autoFocus={!isMobile}
              />
              <div className="flex gap-2 sm:gap-3">
                <button
                  type="submit"
                  disabled={isVerifying}
                  className="app-button app-button--primary min-w-[84px] flex-1 sm:flex-none whitespace-nowrap"
                >
                  {isVerifying ? (
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  ) : (
                    '解锁'
                  )}
                </button>
                {/* 桌面端：生物识别小按钮 */}
                {!isMobile && isBiometricSupported && (
                  <button
                    type="button"
                    onClick={handleBiometricUnlock}
                    disabled={isBiometricVerifying}
                    className="app-button app-button--secondary"
                    title="指纹/面容解锁"
                  >
                    {isBiometricVerifying ? (
                      <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    ) : (
                      <Icon className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 008 4.07M3 15.364c.64-1.319 1-2.8 1-4.364 0-1.457.39-2.823 1.07-4" />
                      </Icon>
                    )}
                  </button>
                )}
              </div>
            </form>
              </>
            )}
            
            {/* 错误提示与登录失效兜底 */}
            {error && (
              <p role="alert" className="mt-2.5 text-center text-sm sm:text-left" style={{ color: 'var(--color-danger-text)' }}>{error}</p>
            )}
            {needsReauth && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs sm:justify-start" style={{ color: 'var(--color-muted)' }}>
                <span>当前会话未登录或已过期，可退出锁定重新登录：</span>
                <button
                  type="button"
                  onClick={handleReturnToLogin}
                  className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium theme-primary-text hover:underline"
                >
                  返回登录
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
