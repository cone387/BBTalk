import SettingsLayout from '../components/layout/SettingsLayout'
import Icon from '../components/ui/Icon'
import { useTheme, WEB_THEMES, type WebTheme } from '../theme/ThemeContext'

function MiniWebPreview({ theme }: { theme: WebTheme }) {
  const c = theme.preview
  return (
    <div
      aria-hidden="true"
      className="relative h-32 w-full overflow-hidden rounded-lg border p-2.5 flex gap-2"
      style={{ background: c.background, borderColor: c.border }}
    >
      {/* 迷你侧栏 */}
      <div
        className="w-12 shrink-0 rounded-md p-1.5 flex flex-col gap-1.5"
        style={{ background: c.sidebar }}
      >
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-[4px]" style={{ background: 'linear-gradient(135deg, #FF3D60, #FF9666)' }} />
          <span className="h-1.5 flex-1 rounded-full" style={{ background: c.text, opacity: 0.7 }} />
        </div>
        <div className="h-2 rounded" style={{ background: c.primaryLight }} />
        <div className="h-1.5 w-4/5 rounded" style={{ background: c.textTertiary, opacity: 0.35 }} />
        <div className="h-1.5 w-3/5 rounded" style={{ background: c.textTertiary, opacity: 0.25 }} />
      </div>

      {/* 迷你记录流 */}
      <div className="min-w-0 flex-1 flex flex-col gap-1.5">
        <div
          className="rounded-md border p-2"
          style={{ background: c.cardBg, borderColor: c.border }}
        >
          <p className="truncate text-[10px] font-medium leading-tight" style={{ color: c.text }}>
            傍晚的风很温柔，随手记下这一刻。
          </p>
          <div className="mt-1.5 flex items-center gap-1">
            <span
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-medium"
              style={{ background: c.primaryLight, color: c.primary }}
            >
              <span className="h-1 w-1 rounded-full" style={{ background: c.primary }} />
              日常
            </span>
            <span
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px]"
              style={{ background: c.surfaceSecondary, color: c.textSecondary }}
            >
              灵感
            </span>
            <span className="ml-auto text-[8px]" style={{ color: c.textTertiary }}>刚刚</span>
          </div>
        </div>

        <div
          className="rounded-md border px-2 py-1.5"
          style={{ background: c.cardBg, borderColor: c.border }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[9px]" style={{ color: c.textSecondary }}>
              记下一句喜欢的话，留给明天。
            </span>
            <span className="h-3.5 w-8 shrink-0 rounded" style={{ background: c.primary }} />
          </div>
        </div>
      </div>
    </div>
  )
}

function SystemSplitPreview() {
  const light = WEB_THEMES.find(t => t.key === 'light') ?? WEB_THEMES[0]
  const dark = WEB_THEMES.find(t => t.key === 'dark') ?? WEB_THEMES[1]
  return (
    <div
      aria-hidden="true"
      className="flex h-14 w-20 shrink-0 overflow-hidden rounded-lg border"
      style={{ borderColor: 'var(--color-line-strong)' }}
    >
      <div className="flex flex-1 items-center justify-center p-1.5" style={{ background: light.preview.background }}>
        <div className="w-full space-y-1 rounded p-1" style={{ background: light.preview.cardBg }}>
          <div className="h-1 w-4/5 rounded-full" style={{ background: light.preview.text }} />
          <div className="h-1 w-1/2 rounded-full" style={{ background: light.preview.primary }} />
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center p-1.5" style={{ background: dark.preview.background }}>
        <div className="w-full space-y-1 rounded p-1" style={{ background: dark.preview.cardBg }}>
          <div className="h-1 w-4/5 rounded-full" style={{ background: dark.preview.text }} />
          <div className="h-1 w-1/2 rounded-full" style={{ background: dark.preview.primary }} />
        </div>
      </div>
    </div>
  )
}

export default function AppearanceSettingsPage() {
  const { theme, themePreference, setThemePreference } = useTheme()
  const systemActive = themePreference === 'system'

  return (
    <SettingsLayout
      title="外观主题"
      description="选择你喜欢的界面风格，与 App 和桌面端保持一致。"
      active="/settings/appearance"
    >
      <div className="settings-body">
        {/* 跟随系统 */}
        <section aria-labelledby="appearance-system-title">
          <h2 id="appearance-system-title" className="mb-3 px-1 text-sm font-medium text-gray-500">
            自动适配
          </h2>
          <button
            type="button"
            role="radio"
            aria-checked={systemActive}
            onClick={() => setThemePreference('system')}
            className="settings-panel flex w-full items-center gap-4 p-4 sm:p-5 text-left transition-all"
            style={systemActive ? {
              borderColor: 'var(--color-primary)',
              boxShadow: '0 0 0 1px var(--color-primary)',
            } : undefined}
          >
            <SystemSplitPreview />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>跟随系统</span>
                {systemActive && (
                  <span className="rounded-full px-2 py-0.5 text-xs font-medium theme-primary-soft">
                    当前生效：{theme.name}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm" style={{ color: 'var(--color-muted)' }}>
                随设备深浅色外观自动切换，白天清爽、夜晚护眼
              </p>
            </div>
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors"
              style={systemActive
                ? { background: 'var(--color-primary)', borderColor: 'var(--color-primary)', color: '#fff' }
                : { borderColor: 'var(--color-line-strong)' }}
            >
              {systemActive && (
                <Icon className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </Icon>
              )}
            </span>
          </button>
        </section>

        {/* 主题风格网格 */}
        <section aria-labelledby="appearance-themes-title">
          <h2 id="appearance-themes-title" className="mb-3 px-1 text-sm font-medium text-gray-500">
            精选主题
          </h2>
          <div role="radiogroup" aria-label="选择主题风格" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {WEB_THEMES.map(item => {
              const selected = !systemActive && themePreference === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setThemePreference(item.key)}
                  className="settings-panel flex flex-col gap-3 p-4 text-left transition-all"
                  style={selected ? {
                    borderColor: 'var(--color-primary)',
                    boxShadow: '0 0 0 1px var(--color-primary)',
                  } : undefined}
                >
                  <MiniWebPreview theme={item} />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ background: item.preview.primary }}
                        />
                        <span className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>
                          {item.name}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-5" style={{ color: 'var(--color-muted)' }}>
                        {item.description}
                      </p>
                    </div>
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                      style={selected
                        ? { background: 'var(--color-primary)', borderColor: 'var(--color-primary)', color: '#fff' }
                        : { borderColor: 'var(--color-line-strong)' }}
                    >
                      {selected && (
                        <Icon className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </Icon>
                      )}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </SettingsLayout>
  )
}
