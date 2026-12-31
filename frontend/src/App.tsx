import { BrowserRouter, Link, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Provider } from 'react-redux'
import { lazy, Suspense, useEffect, useState, useRef } from 'react'
import { store } from './store'
import { getAccessToken, initAuth } from './services/auth'
import { subscribeAuthSession } from './services/authSessionScope'
import { hydrateUserPreferences } from './services/api/preferencesApi'
import WelcomeGate from './components/welcome/WelcomeGate'
import { ThemeProvider } from './theme/ThemeContext'
import { hasStoredThemePreference } from './theme/themes'

const BBTalkPage = lazy(() => import('./pages/BBTalkPage'))
const LandingPage = lazy(() => import('./pages/LandingPage'))
const DeployGuidePage = lazy(() => import('./pages/DeployGuidePage'))
const ComparePage = lazy(() => import('./pages/ComparePage'))
const EnglishLandingPage = lazy(() => import('./pages/EnglishLandingPage'))
const PublicBBTalkPage = lazy(() => import('./pages/PublicBBTalkPage'))
const BBTalkDetailPage = lazy(() => import('./pages/BBTalkDetailPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const DemoEntryPage = lazy(() => import('./pages/DemoEntryPage'))
const DesktopAuthorizePage = lazy(() => import('./pages/DesktopAuthorizePage'))
const PrivacyLockPage = lazy(() => import('./pages/PrivacyLockPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const AccountSettingsPage = lazy(() => import('./pages/AccountSettingsPage'))
const PrivacySettingsPage = lazy(() => import('./pages/PrivacySettingsPage'))
const StatusPage = lazy(() => import('./pages/StatusPage'))
const StorageSettingsPage = lazy(() => import('./pages/StorageSettingsPage'))
const S3ConfigListPage = lazy(() => import('./pages/S3ConfigListPage'))
const DataManagementPage = lazy(() => import('./pages/DataManagementPage'))
const WelcomeSettingsPage = lazy(() => import('./pages/WelcomeSettingsPage'))
const ReminderSettingsPage = lazy(() => import('./pages/ReminderSettingsPage'))
const AppearanceSettingsPage = lazy(() => import('./pages/AppearanceSettingsPage'))
const TagManagementPage = lazy(() => import('./pages/TagManagementPage'))
const CalendarPage = lazy(() => import('./pages/CalendarPage'))

interface AppProps {
  basename?: string;
}

// 全局状态，防止 HMR/StrictMode 重复初始化
let authPromise: Promise<{ ready: boolean; authenticated: boolean; error: string | null }> | null = null;

const PRIVACY_STATE_KEY = 'bbtalk_privacy_mode'
const PRIVACY_TIMESTAMP_KEY = 'bbtalk_privacy_timestamp'

function RouteSeoSync() {
  const { pathname } = useLocation()
  useEffect(() => {
    const isPrivateOrUtility =
      pathname === '/login' ||
      pathname === '/demo' ||
      pathname === '/locked' ||
      pathname === '/app' ||
      pathname === '/calendar' ||
      pathname === '/desktop/authorize' ||
      pathname === '/settings' ||
      pathname.startsWith('/settings/')

    const isKnownPublic =
      pathname === '/' ||
      pathname === '/about' ||
      pathname === '/deploy' ||
      pathname === '/compare' ||
      pathname === '/en' ||
      pathname === '/public' ||
      pathname.startsWith('/detail/') ||
      pathname.startsWith('/bbtalk/')

    const robotsContent = isPrivateOrUtility || !isKnownPublic ? 'noindex, nofollow' : 'index, follow'
    let robotsMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta')
      robotsMeta.setAttribute('name', 'robots')
      document.head.appendChild(robotsMeta)
    }
    robotsMeta.setAttribute('content', robotsContent)

    const canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (canonicalLink && isKnownPublic) {
      try {
        const origin = new URL(canonicalLink.href).origin
        const canonicalPath = pathname === '/' || pathname === '/about' ? '/' : pathname
        canonicalLink.href = `${origin}${canonicalPath}`
      } catch {
        // ignore invalid canonical href
      }
    }
  }, [pathname])
  return null
}

function NotFoundPage() {
  useEffect(() => {
    const previousTitle = document.title
    document.title = '页面未找到 · BBTalk'
    return () => { document.title = previousTitle }
  }, [])
  return (
    <main className="app-page flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="text-sm font-semibold theme-primary-text">404</p>
      <h1 className="mt-2 text-2xl font-bold" style={{ color: 'var(--color-ink)' }}>页面不存在</h1>
      <p className="mt-2 text-sm" style={{ color: 'var(--color-muted)' }}>你访问的地址可能已移动或不存在。</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link to="/" className="app-button app-button--primary">
          返回首页
        </Link>
        <Link to="/about" className="app-button app-button--secondary">
          了解 BBTalk
        </Link>
      </div>
    </main>
  )
}

function RouteViewport({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  const viewport = useRef<HTMLDivElement>(null)
  useEffect(() => { viewport.current?.scrollTo(0, 0) }, [pathname])
  return <div ref={viewport} className="h-full overflow-y-auto" data-testid="route-viewport">{children}</div>
}

function RouteLoading() {
  return (
    <div className="flex h-full min-h-48 items-center justify-center text-sm text-gray-500" role="status" aria-live="polite">
      页面加载中…
    </div>
  )
}

function LoginRoute({ authenticated }: { authenticated: boolean }) {
  const { search } = useLocation()
  if (!authenticated) return <LoginPage />
  const next = new URLSearchParams(search).get('next')
  const destination = next?.startsWith('/desktop/authorize?') ? next : '/'
  if (destination.startsWith('/desktop/authorize?')) {
    return <Navigate replace to={destination} />
  }
  const locked = localStorage.getItem(PRIVACY_STATE_KEY) === 'true'
  return <Navigate replace to={locked ? '/locked' : destination} />
}

// 防窥模式检查组件
function PrivacyModeChecker({
  authenticated,
  children,
}: {
  authenticated: boolean
  children: React.ReactNode
}) {
  const { pathname } = useLocation()
  // Resolve the privacy gate before rendering child redirects or private content.
  // /desktop/authorize 不展示私有内容，允许已登录防窥态直接完成桌面端授权，同时保持网页防窥锁定。
  const isLocked = localStorage.getItem(PRIVACY_STATE_KEY) === 'true'

  useEffect(() => {
    if (!authenticated && isLocked) {
      localStorage.removeItem(PRIVACY_STATE_KEY)
      localStorage.removeItem(PRIVACY_TIMESTAMP_KEY)
    }
  }, [authenticated, isLocked])

  if (!authenticated) {
    if (
      isLocked &&
      (pathname === '/' ||
        pathname === '/app' ||
        pathname === '/locked' ||
        pathname === '/calendar' ||
        pathname === '/settings' ||
        pathname.startsWith('/settings/'))
    ) {
      return <Navigate to="/login" replace />
    }
    return <>{children}</>
  }

  if (isLocked && pathname !== '/locked' && pathname !== '/login' && pathname !== '/desktop/authorize') {
    return <Navigate to="/locked" replace />
  }
  return <>{children}</>
}

export default function App({ basename = '/' }: AppProps) {
  return (
    <ThemeProvider autoHydrate={false}>
      <Provider store={store}>
        <BrowserRouter basename={basename} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <RouteSeoSync />
          <RouteViewport>
            <Suspense fallback={<RouteLoading />}>
              <Routes>
                <Route path="/about" element={<LandingPage />} />
                <Route path="/deploy" element={<DeployGuidePage />} />
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/en" element={<EnglishLandingPage />} />
                <Route path="/*" element={<ApplicationRoutes />} />
              </Routes>
            </Suspense>
          </RouteViewport>
        </BrowserRouter>
      </Provider>
    </ThemeProvider>
  )
}

function ApplicationRoutes() {
  const [authReady, setAuthReady] = useState(false)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const isWujie = !!window.__POWERED_BY_WUJIE__

  useEffect(() => {
    // 如果已经有初始化在进行，等待它完成
    if (authPromise) {
      authPromise.then(result => {
        setAuthReady(result.ready)
        setIsAuthenticated(result.authenticated)
        if (result.error) setAuthError(result.error)
      })
      return
    }

    // 创建初始化 Promise
    authPromise = (async () => {
      try {
        // 如果是子应用，直接使用主应用认证
        if (isWujie) {
          console.log('[BBTalk] 子应用模式，使用主应用认证')
          return { ready: true, authenticated: true, error: null }
        }

        // 独立运行模式，检查认证状态
        console.log('[BBTalk] 独立运行模式，检查认证状态')
        
        const authenticated = await initAuth()
        console.log('[BBTalk] 认证结果:', authenticated)

        if (authenticated) {
          // 本地尚无缓存主题时，在展示工作区前短超时等待云端主题同步，避免先暗色后跳亮色
          if (!hasStoredThemePreference()) {
            await hydrateUserPreferences({ timeoutMs: 800 })
          } else {
            void hydrateUserPreferences()
          }
        }

        return { ready: true, authenticated, error: null }
      } catch (error) {
        console.error('[BBTalk] 初始化错误:', error)
        return { ready: true, authenticated: false, error: null }
      }
    })()

    authPromise.then(result => {
      setAuthReady(result.ready)
      setIsAuthenticated(result.authenticated)
      if (result.error) setAuthError(result.error)
    })
  }, [isWujie])

  // 会话在后台过期（refresh 401）或其它标签页退出时实时同步认证状态，
  // 防止用户滞留在 /locked 或受保护页后输入密码报「用户未登录」。
  useEffect(() => {
    if (!authReady || isWujie) return
    return subscribeAuthSession(() => {
      const authed = Boolean(getAccessToken())
      setIsAuthenticated(authed)
      if (authed) {
        void hydrateUserPreferences()
      }
    })
  }, [authReady, isWujie])

  // 错误状态
  if (authError) {
    return (
      <main className="app-page flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <div role="alert" className="status-banner status-banner--danger max-w-md w-full">
          {authError}
        </div>
        <button type="button" onClick={() => window.location.reload()} className="app-button app-button--primary">
          重新加载
        </button>
      </main>
    )
  }

  // 认证就绪前显示 loading
  if (!authReady) {
    return (
      <div className="app-page flex min-h-screen flex-col items-center justify-center gap-4" role="status" aria-live="polite">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-gray-200" style={{ borderTopColor: 'var(--color-primary)' }} />
        <p className="text-sm" style={{ color: 'var(--color-muted)' }}>加载中...</p>
      </div>
    )
  }

  const routes = (
          <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route path="/app" element={<Navigate to={isAuthenticated ? '/' : '/login'} replace />} />
            <Route path="/demo" element={<DemoEntryPage authenticated={isAuthenticated} />} />
            {/* 登录页面 */}
            <Route path="/login" element={<LoginRoute authenticated={isAuthenticated} />} />
            <Route path="/desktop/authorize" element={<DesktopAuthorizePage />} />
            
            {/* 防窥锁定页面仅用于已登录会话；会话失效时直接跳转登录页 */}
            <Route
              path="/locked"
              element={isAuthenticated ? <PrivacyLockPage /> : <Navigate to="/login" replace />}
            />
            
            {/* 公开页面 - 无需登录 */}
            <Route path="/public" element={<PublicBBTalkPage />} />
            
            {/* 详情页面 - 支持公开碎碎念免登录访问，私密由页面内部判定 */}
            <Route path="/detail/:id" element={<BBTalkDetailPage />} />
            <Route path="/bbtalk/:id" element={<BBTalkDetailPage />} />

            {/* 未登录展示产品介绍，已登录保持原有记录首页。 */}
            <Route 
              path="/" 
              element={
                isAuthenticated 
                  ? <BBTalkPage /> 
                  : <LandingPage />
              } 
            />
            
            <Route 
              path="/settings" 
              element={
                isAuthenticated 
                  ? <SettingsPage /> 
                  : <Navigate to="/login" replace />
              } 
            />
            
            <Route 
              path="/settings/privacy" 
              element={
                isAuthenticated 
                  ? <PrivacySettingsPage /> 
                  : <Navigate to="/login" replace />
              } 
            />
            
            <Route 
              path="/settings/storage" 
              element={
                isAuthenticated 
                  ? <StorageSettingsPage /> 
                  : <Navigate to="/login" replace />
              } 
            />
                        
            <Route 
              path="/settings/storage/s3" 
              element={
                isAuthenticated 
                  ? <S3ConfigListPage /> 
                  : <Navigate to="/login" replace />
              } 
            />
            
            <Route 
              path="/settings/data" 
              element={
                isAuthenticated 
                  ? <DataManagementPage /> 
                  : <Navigate to="/login" replace />
              } 
            />
            
            <Route path="/settings/status" element={isAuthenticated ? <StatusPage /> : <Navigate to="/login" replace />} />
            <Route path="/settings/account" element={isAuthenticated ? <AccountSettingsPage /> : <Navigate to="/login" replace />} />
            <Route path="/settings/welcome" element={isAuthenticated ? <WelcomeSettingsPage /> : <Navigate to="/login" replace />} />
            <Route path="/settings/reminders" element={isAuthenticated ? <ReminderSettingsPage /> : <Navigate to="/login" replace />} />
            <Route path="/settings/appearance" element={isAuthenticated ? <AppearanceSettingsPage /> : <Navigate to="/login" replace />} />
            <Route path="/settings/tags" element={isAuthenticated ? <TagManagementPage /> : <Navigate to="/login" replace />} />
            <Route path="/calendar" element={isAuthenticated ? <CalendarPage /> : <Navigate to="/login" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          </Suspense>
  )
  return (
    <PrivacyModeChecker authenticated={isAuthenticated}>
      {isAuthenticated ? <WelcomeGate>{routes}</WelcomeGate> : routes}
    </PrivacyModeChecker>
  )
}
