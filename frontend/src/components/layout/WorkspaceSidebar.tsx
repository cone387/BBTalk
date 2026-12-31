import Icon from '../ui/Icon'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import AppBrand from '../AppBrand'
import UserAvatar from '../UserAvatar'
import { getCurrentUser } from '../../services/auth'
import { useTheme } from '../../theme/ThemeContext'

const primaryDestinations = [
  { path: '/', label: '记录', icon: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5' },
  { path: '/calendar', label: '日历', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
  { path: '/settings', label: '设置', icon: 'M12 8a4 4 0 100 8 4 4 0 000-8M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z' },
]

const settingsDestinations = [
  { path: '/settings/account', label: '账号', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0M4 21v-2a8 8 0 0116 0v2' },
  { path: '/settings/appearance', label: '外观', icon: 'M12 3a9 9 0 100 18h1.5a2.5 2.5 0 000-5H12a2 2 0 01-2-2V13a1 1 0 011-1h6a4 4 0 004-4 5 5 0 00-5-5h-4zM7.5 11.5h.01M9.5 7.5h.01M14.5 7.5h.01' },
  { path: '/settings/tags', label: '标签', icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z' },
  { path: '/settings/welcome', label: '扉页', icon: 'M5 4h14v16H5zM8 8h8M8 12h6M8 16h4' },
  { path: '/settings/reminders', label: '提醒', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
  { path: '/settings/privacy', label: '隐私', icon: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4' },
  { path: '/settings/data', label: '数据', icon: 'M12 3v12m-4-4l4 4 4-4M4 16v5h16v-5' },
  { path: '/settings/storage', label: '存储', icon: 'M4 5h16v6H4zM4 13h16v6H4zM8 8h.01M8 16h.01' },
  { path: '/settings/status', label: '状态', icon: 'M3 12h4l3-8 4 16 3-8h4' },
]

export default function WorkspaceSidebar({ active, children, footer, isPublic = false }: {
  active: string; children?: ReactNode; footer?: ReactNode; isPublic?: boolean
}) {
  const navigate = useNavigate()
  const { isDark, setThemeMode } = useTheme()
  const currentUser = !isPublic ? getCurrentUser() : null
  const inSettings = !isPublic && active.startsWith('/settings')
  const visiblePrimary = isPublic ? primaryDestinations.slice(0, 1) : primaryDestinations

  const triggerQuickLock = () => {
    localStorage.setItem('bbtalk_privacy_mode', 'true')
    localStorage.setItem('bbtalk_privacy_timestamp', String(Date.now()))
    navigate('/locked', { replace: true })
  }

  return (
    <aside aria-label="桌面侧栏" className="workspace-sidebar">
      <div className="workspace-brand">
        <button type="button" onClick={() => navigate(isPublic ? '/public' : '/')} className="text-left">
          <AppBrand />
        </button>
      </div>
      {children && <div className="workspace-sidebar-content subtle-scrollbar">{children}</div>}
      <nav aria-label="工作区导航" className="workspace-nav min-h-0 flex-1 overflow-y-auto subtle-scrollbar pb-4">
        {visiblePrimary.map(item => (
          <button
            key={item.path}
            type="button"
            aria-current={active === item.path ? 'page' : undefined}
            onClick={() => navigate(isPublic && item.path === '/' ? '/public' : item.path)}
            className="workspace-nav-link"
          >
            <Icon aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
              <path d={item.icon} />
            </Icon>
            {item.label}
          </button>
        ))}

        {inSettings && (
          <>
            <div className="my-3 border-t px-3 pt-3" style={{ borderColor: 'var(--color-line-subtle)' }}>
              <span className="text-[11px] font-medium" style={{ color: 'var(--color-faint)' }}>偏好与管理</span>
            </div>
            {settingsDestinations.map(item => (
              <button
                key={item.path}
                type="button"
                aria-current={active === item.path ? 'page' : undefined}
                onClick={() => navigate(item.path)}
                className="workspace-nav-link"
              >
                <Icon aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                  <path d={item.icon} />
                </Icon>
                {item.label}
              </button>
            ))}
          </>
        )}
      </nav>

      <div className="workspace-sidebar-footer">
        {footer || (
          <div className="flex items-center gap-1">
            {currentUser && !inSettings ? (
              <button
                type="button"
                onClick={() => navigate('/settings')}
                aria-label="账户与设置"
                title={currentUser.display_name || currentUser.email}
                className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 text-left transition-colors hover:bg-[var(--color-hover)]"
              >
                <UserAvatar
                  src={currentUser.avatar}
                  label={currentUser.display_name || currentUser.email || 'B'}
                  className="h-8 w-8"
                  textClassName="text-xs"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium" style={{ color: 'var(--color-ink)' }}>
                    {currentUser.display_name || currentUser.email || '账户'}
                  </span>
                  {currentUser.email && (
                    <span className="block truncate text-[11px]" style={{ color: 'var(--color-muted)' }}>
                      {currentUser.email}
                    </span>
                  )}
                </span>
              </button>
            ) : (
              <span className="flex-1 text-xs font-medium" style={{ color: 'var(--color-faint)' }}>
                {inSettings ? 'BBTalk · 偏好设置' : 'BBTalk'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setThemeMode(isDark ? 'light' : 'dark')}
              aria-label={isDark ? '切换到浅色模式' : '切换到深色模式'}
              title={isDark ? '切换到浅色模式' : '切换到深色模式'}
              className="app-icon-button !min-h-8 !min-w-8"
            >
              <Icon className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {isDark
                  ? <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364-6.364-1.414 1.414M7.05 16.95l-1.414 1.414m12.728 0-1.414-1.414M7.05 7.05 5.636 5.636M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                  : <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />}
              </Icon>
            </button>
            {!isPublic && (
              <button
                type="button"
                onClick={triggerQuickLock}
                aria-label="立即防窥锁定"
                title="立即防窥锁定"
                className="app-icon-button !min-h-8 !min-w-8"
              >
                <Icon className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </Icon>
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
