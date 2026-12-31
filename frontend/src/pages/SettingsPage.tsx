import Icon from '../components/ui/Icon'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCurrentUser, logout } from '../services/auth'
import { useActionFeedback } from '../hooks/useActionFeedback'
import Button from '../components/ui/Button'
import SettingsLayout from '../components/layout/SettingsLayout'
import UserAvatar from '../components/UserAvatar'
import { useTheme } from '../theme/ThemeContext'

const PRIVACY_STATE_KEY = 'bbtalk_privacy_mode'
const PRIVACY_TIMESTAMP_KEY = 'bbtalk_privacy_timestamp'

interface SettingCardItem {
  key: string
  title: string
  description: string
  path?: string
  badge?: string
  icon: string
  action?: () => void
}

interface SettingSection {
  id: string
  title: string
  items: SettingCardItem[]
}

export default function SettingsPage() {
  const navigate = useNavigate()
  const [currentUser] = useState(getCurrentUser())
  const feedback = useActionFeedback()
  const { summaryLabel } = useTheme()

  const themeBadge = summaryLabel

  const handleLockNow = () => {
    localStorage.setItem(PRIVACY_STATE_KEY, 'true')
    localStorage.setItem(PRIVACY_TIMESTAMP_KEY, String(Date.now()))
    navigate('/locked', { replace: true })
  }

  const sections: SettingSection[] = [
    {
      id: 'personalization',
      title: '个性化',
      items: [
        {
          key: 'appearance',
          title: '外观主题',
          description: '跟随系统、深色模式与多种主题色',
          path: '/settings/appearance',
          badge: themeBadge,
          icon: 'M12 3a9 9 0 100 18h1.5a2.5 2.5 0 000-5H12a2 2 0 01-2-2V13a1 1 0 011-1h6a4 4 0 004-4 5 5 0 00-5-5h-4zM7.5 11.5h.01M9.5 7.5h.01M14.5 7.5h.01',
        },
        {
          key: 'tags',
          title: '标签管理',
          description: '重命名、自定义颜色与拖拽排序',
          path: '/settings/tags',
          icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
        },
        {
          key: 'welcome',
          title: '文案欢迎页',
          description: '自己的文案池，每次打开遇见一句',
          path: '/settings/welcome',
          icon: 'M5 4h14v16H5zM8 8h8M8 12h6M8 16h4',
        },
        {
          key: 'reminders',
          title: '记录提醒',
          description: '每日提醒时段与次数，手机和桌面端同步生效',
          path: '/settings/reminders',
          icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
        },
      ],
    },
    {
      id: 'privacy-security',
      title: '隐私与安全',
      items: [
        {
          key: 'privacy',
          title: '防窥设置',
          description: '自动锁定时长、倒计时浮窗显示',
          path: '/settings/privacy',
          icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
        },
        {
          key: 'lock-now',
          title: '立即锁定',
          description: '隐藏历史记录，锁定态仍可快速记一条',
          action: handleLockNow,
          icon: 'M8 11V7a4 4 0 118 0m-9 4h10a2 2 0 012 2v5a2 2 0 01-2 2H7a2 2 0 01-2-2v-5a2 2 0 012-2z',
        },
        {
          key: 'account',
          title: '账户设置',
          description: '显示名称、邮箱、简介与登录密码',
          path: '/settings/account',
          icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0M4 21v-2a8 8 0 0116 0v2',
        },
      ],
    },
    {
      id: 'data-advanced',
      title: '数据与高级',
      items: [
        {
          key: 'data',
          title: '数据管理',
          description: '备份、导入导出与数据迁移',
          path: '/settings/data',
          icon: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
        },
        {
          key: 'storage',
          title: '存储设置',
          description: '服务器存储、S3 云存储配置',
          path: '/settings/storage',
          icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4',
        },
        {
          key: 'status',
          title: '运行状态',
          description: '服务连接、当前存储与最近备份',
          path: '/settings/status',
          icon: 'M3 12h4l3-8 4 16 3-8h4',
        },
        {
          key: 'about',
          title: '产品介绍',
          description: '了解 BBTalk、多端下载与自托管',
          path: '/about',
          icon: 'M12 8h.01M11 12h1v5h1M22 12a10 10 0 11-20 0 10 10 0 0120 0',
        },
      ],
    },
  ]

  return (
    <SettingsLayout title="设置" description="定制外观、保护隐私与管理你的数据。" active="/settings" backTo="/" backLabel="返回记录">
      {feedback.feedback}
      <div className="settings-body space-y-7">
        {currentUser && (() => {
          const accountLabel = currentUser.display_name || currentUser.email || '账户'
          return (
            <section aria-label="当前账户" className="app-surface flex items-center gap-4 p-5 sm:p-6">
              <UserAvatar
                src={currentUser.avatar}
                label={accountLabel}
                className="h-12 w-12"
                textClassName="text-xl"
              />
              <div className="min-w-0 flex-1">
                <p className="break-words text-base font-semibold" style={{ color: 'var(--color-ink)' }}>{accountLabel}</p>
                {currentUser.display_name && currentUser.email && (
                  <p className="mt-1 break-all text-sm" style={{ color: 'var(--color-muted)' }}>{currentUser.email}</p>
                )}
              </div>
            </section>
          )
        })()}

        {sections.map(section => (
          <section key={section.id} aria-labelledby={`settings-section-${section.id}`}>
            <h2 id={`settings-section-${section.id}`} className="mb-3 px-1 text-sm font-medium" style={{ color: 'var(--color-muted)' }}>
              {section.title}
            </h2>
            <div className={`grid gap-3 ${section.items.length === 3 ? 'sm:grid-cols-2 xl:grid-cols-3' : 'lg:grid-cols-2'}`}>
              {section.items.map(item => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => item.action ? item.action() : item.path && navigate(item.path)}
                  className="settings-panel flex min-h-24 items-center gap-4 p-5 text-left"
                >
                  <span className="app-setting-icon">
                    <Icon aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                    </Icon>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>{item.title}</span>
                      {item.badge && (
                        <span className="rounded-full px-2 py-0.5 text-xs font-medium theme-primary-soft">
                          {item.badge}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-sm leading-5" style={{ color: 'var(--color-muted)' }}>{item.description}</span>
                  </span>
                  <Icon name="chevronRight" aria-hidden="true" className="h-4 w-4 shrink-0" style={{ color: 'var(--color-faint)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24" />
                </button>
              ))}
            </div>
          </section>
        ))}

        {currentUser && (
          <div className="border-t pt-5" style={{ borderColor: 'var(--color-line)' }}>
            <Button
              variant="danger"
              className="w-full sm:w-auto"
              onClick={() => feedback.confirm({
                title: '退出登录',
                message: '确定退出当前账号？',
                confirmLabel: '退出登录',
                action: async () => { await logout() },
              })}
            >
              <Icon aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </Icon>
              退出登录
            </Button>
          </div>
        )}
      </div>
    </SettingsLayout>
  )
}
