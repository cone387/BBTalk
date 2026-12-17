import SettingsLayout from '../components/layout/SettingsLayout'
import Icon from '../components/ui/Icon'
import { useTheme, THEME_ACCENTS, type ThemeMode } from '../theme/ThemeContext'

const MODE_OPTIONS: Array<{
  key: ThemeMode
  title: string
  description: string
}> = [
  { key: 'system', title: '跟随系统', description: '随设备深浅色自动切换' },
  { key: 'light', title: '浅色模式', description: '清爽通透，日间阅读舒适' },
  { key: 'dark', title: '深色模式', description: '柔和夜色，夜间记录更专注' },
]

function ModeThumb({ mode, primary }: { mode: ThemeMode; primary: string }) {
  if (mode === 'system') {
    return (
      <div aria-hidden="true" className="flex h-20 w-full overflow-hidden rounded-lg border" style={{ borderColor: 'var(--color-line-strong)' }}>
        <div className="flex-1 p-2" style={{ background: '#F8F9FB' }}>
          <div className="h-full rounded border p-1.5 space-y-1.5" style={{ background: '#FFFFFF', borderColor: '#E5E7EB' }}>
            <div className="h-1.5 w-4/5 rounded-full" style={{ background: '#111827' }} />
            <div className="h-1.5 w-1/2 rounded-full" style={{ background: primary }} />
          </div>
        </div>
        <div className="flex-1 p-2" style={{ background: '#181B22' }}>
          <div className="h-full rounded border p-1.5 space-y-1.5" style={{ background: '#20242D', borderColor: '#334155' }}>
            <div className="h-1.5 w-4/5 rounded-full" style={{ background: '#F1F5F9' }} />
            <div className="h-1.5 w-1/2 rounded-full" style={{ background: primary }} />
          </div>
        </div>
      </div>
    )
  }
  const dark = mode === 'dark'
  return (
    <div
      aria-hidden="true"
      className="flex h-20 w-full gap-1.5 overflow-hidden rounded-lg border p-2"
      style={{
        background: dark ? '#181B22' : '#F8F9FB',
        borderColor: dark ? '#334155' : '#E5E7EB',
      }}
    >
      <div className="w-10 rounded p-1.5 space-y-1" style={{ background: dark ? '#14161A' : '#F3F4F7' }}>
        <div className="h-2 w-2 rounded-sm" style={{ background: 'linear-gradient(135deg, #FF3D60, #FF9666)' }} />
        <div className="h-1.5 w-full rounded" style={{ background: primary, opacity: 0.35 }} />
        <div className="h-1 w-3/4 rounded" style={{ background: dark ? '#64748B' : '#CBD5E1' }} />
      </div>
      <div className="flex-1 rounded border p-2 space-y-1.5" style={{ background: dark ? '#20242D' : '#FFFFFF', borderColor: dark ? '#334155' : '#E5E7EB' }}>
        <div className="h-1.5 w-3/4 rounded-full" style={{ background: dark ? '#E2E8F0' : '#1E293B' }} />
        <div className="h-1.5 w-1/2 rounded-full" style={{ background: dark ? '#64748B' : '#94A3B8' }} />
        <div className="flex items-center justify-between pt-1">
          <div className="h-2 w-8 rounded-full" style={{ background: primary, opacity: 0.25 }} />
          <div className="h-3 w-8 rounded" style={{ background: primary }} />
        </div>
      </div>
    </div>
  )
}

export default function AppearanceSettingsPage() {
  const { themeMode, themeAccent, accent, isDark, setThemeMode, setThemeAccent } = useTheme()
  const activePrimary = isDark ? accent.primaryDark : accent.primary

  return (
    <SettingsLayout
      title="外观主题"
      description="自由组合深浅色模式与强调色，设置会自动同步到你的账号。"
      active="/settings/appearance"
    >
      <div className="settings-body space-y-8">
        {/* 外观模式：3 列整齐无留白 */}
        <section aria-labelledby="appearance-mode-title">
          <h2 id="appearance-mode-title" className="mb-3 px-1 text-sm font-medium" style={{ color: 'var(--color-muted)' }}>
            外观模式
          </h2>
          <div role="radiogroup" aria-label="外观模式" className="grid gap-4 sm:grid-cols-3">
            {MODE_OPTIONS.map(option => {
              const selected = themeMode === option.key
              return (
                <button
                  key={option.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setThemeMode(option.key)}
                  className="settings-panel flex flex-col gap-3 p-4 text-left transition-all"
                  style={selected ? {
                    borderColor: 'var(--color-primary)',
                    boxShadow: '0 0 0 1px var(--color-primary)',
                  } : undefined}
                >
                  <ModeThumb mode={option.key} primary={activePrimary} />
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="block text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{option.title}</span>
                      <span className="mt-0.5 block text-xs" style={{ color: 'var(--color-muted)' }}>{option.description}</span>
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

        {/* 主题强调色：4 列整齐无留白，可与深色模式自由搭配 */}
        <section aria-labelledby="appearance-accent-title">
          <h2 id="appearance-accent-title" className="mb-3 px-1 text-sm font-medium" style={{ color: 'var(--color-muted)' }}>
            主题强调色
          </h2>
          <div role="radiogroup" aria-label="主题强调色" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {THEME_ACCENTS.map(item => {
              const selected = themeAccent === item.key
              const swatch = isDark ? item.primaryDark : item.primary
              return (
                <button
                  key={item.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setThemeAccent(item.key)}
                  className="settings-panel flex items-center gap-3 p-4 text-left transition-all"
                  style={selected ? {
                    borderColor: 'var(--color-primary)',
                    boxShadow: '0 0 0 1px var(--color-primary)',
                  } : undefined}
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                    style={{ background: swatch }}
                  >
                    {selected && (
                      <Icon className="h-4 w-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </Icon>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{item.name}</span>
                    <span className="mt-0.5 block truncate text-xs" style={{ color: 'var(--color-muted)' }}>{item.description}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </SettingsLayout>
  )
}
