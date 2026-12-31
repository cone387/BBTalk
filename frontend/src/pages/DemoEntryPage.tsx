import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BrandMark } from '../components/AppBrand'
import Button from '../components/ui/Button'
import { getAuthPolicy, getCurrentUser, loginAsDemo } from '../services/auth'
import { hydrateUserPreferences } from '../services/api/preferencesApi'

const PRIVACY_STATE_KEY = 'bbtalk_privacy_mode'
const PRIVACY_TIMESTAMP_KEY = 'bbtalk_privacy_timestamp'

interface DemoEntryPageProps {
  authenticated: boolean
}

export default function DemoEntryPage({ authenticated }: DemoEntryPageProps) {
  const currentUser = authenticated ? getCurrentUser() : null
  const isAlreadyDemo = Boolean(authenticated && currentUser?.is_demo)
  const [status, setStatus] = useState<'loading' | 'confirm_switch' | 'unavailable' | 'error'>(
    authenticated ? (isAlreadyDemo ? 'loading' : 'confirm_switch') : 'loading'
  )
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [switching, setSwitching] = useState(false)
  const started = useRef(false)

  const completeDemoRedirect = () => {
    localStorage.removeItem(PRIVACY_STATE_KEY)
    localStorage.removeItem(PRIVACY_TIMESTAMP_KEY)
    localStorage.setItem('bbtalk_last_activity', String(Date.now()))
    try { sessionStorage.setItem('bbtalk_privacy_unlocked_session', '1') } catch { /* ignore */ }
    void hydrateUserPreferences({ force: true, notify: false })
    window.location.href = '/'
  }

  const triggerDemoLogin = async () => {
    setSwitching(true)
    setErrorMessage('')
    try {
      const policy = await getAuthPolicy()
      if (!policy.demo_login_enabled) {
        setStatus('unavailable')
        return
      }
      const result = await loginAsDemo()
      if (result.success) {
        completeDemoRedirect()
        return
      }
      setErrorMessage(result.error || '体验账号登录失败，请稍后重试')
      setStatus('error')
    } catch {
      setErrorMessage('无法连接服务，请稍后重试')
      setStatus('error')
    } finally {
      setSwitching(false)
    }
  }

  useEffect(() => {
    if (isAlreadyDemo) {
      window.location.href = '/'
      return
    }
    if (authenticated || started.current) return
    started.current = true
    void triggerDemoLogin()
  }, [authenticated, isAlreadyDemo])

  return (
    <div className="app-page auth-layout !py-6">
      <main className="auth-panel text-center">
        <div className="auth-heading">
          <BrandMark className="h-10 w-10 drop-shadow-sm" gradientId="demo-entry-coral" />
          <h1>BBTalk 在线体验</h1>
          {status === 'loading' && (
            <p>正在为你准备预置示例与防偷窥体验环境…</p>
          )}
          {status === 'confirm_switch' && (
            <p>
              你当前已登录账号 {currentUser?.email}，是否切换为公共 Demo 体验账号？
            </p>
          )}
          {status === 'unavailable' && (
            <p>当前服务未开启一键 Demo 体验模式。</p>
          )}
          {status === 'error' && (
            <p>{errorMessage || '进入体验环境失败，请重试。'}</p>
          )}
        </div>

        {status === 'loading' && (
          <div className="my-6 flex justify-center" role="status" aria-live="polite">
            <div
              className="h-9 w-9 animate-spin rounded-full border-2 border-gray-200"
              style={{ borderTopColor: 'var(--color-primary)' }}
            />
          </div>
        )}

        {status === 'confirm_switch' && (
          <div className="mt-6 flex flex-col gap-3">
            <Button
              type="button"
              size="large"
              loading={switching}
              onClick={() => void triggerDemoLogin()}
              className="w-full"
            >
              切换为 Demo 体验账号
            </Button>
            <Link to="/" className="app-button app-button--secondary w-full justify-center">
              返回我的记录
            </Link>
          </div>
        )}

        {(status === 'unavailable' || status === 'error') && (
          <div className="mt-6 flex flex-col gap-3">
            {status === 'error' && (
              <Button
                type="button"
                size="large"
                loading={switching}
                onClick={() => {
                  setStatus('loading')
                  void triggerDemoLogin()
                }}
                className="w-full"
              >
                重试进入 Demo
              </Button>
            )}
            <Link to="/login" className="app-button app-button--primary w-full justify-center">
              前往登录
            </Link>
            <Link to="/about" className="app-button app-button--secondary w-full justify-center">
              了解 BBTalk
            </Link>
          </div>
        )}
      </main>
    </div>
  )
}
