import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from '../components/ui/Icon'
import Button from '../components/ui/Button'
import Select, { type SelectOption } from '../components/ui/Select'
import SettingsLayout from '../components/layout/SettingsLayout'
import { reminderApi, type ReminderSettings } from '../services/api/reminderApi'
import { apiErrorMessage } from '../services/apiErrorMessage'

const START_OPTIONS: SelectOption[] = Array.from({ length: 24 }, (_, hour) => ({
  label: `${String(hour).padStart(2, '0')}:00`,
  value: hour * 60,
}))

const END_OPTIONS: SelectOption[] = Array.from({ length: 24 }, (_, index) => {
  const hour = index + 1
  return {
    label: `${String(hour).padStart(2, '0')}:00`,
    value: hour * 60,
  }
})

const COUNT_OPTIONS: SelectOption[] = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({
  label: `${n} 次`,
  value: n,
}))

function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export default function ReminderSettingsPage() {
  const [settings, setSettings] = useState<ReminderSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [savedNotice, setSavedNotice] = useState('')
  const browserTimezone = useMemo(() => getBrowserTimezone(), [])

  const loadSettings = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const data = await reminderApi.getSettings()
      setSettings(data)
    } catch (error) {
      setLoadError(apiErrorMessage(error, '加载提醒设置失败，请稍后重试'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const applyUpdate = async (patch: Partial<ReminderSettings>) => {
    if (!settings || saving) return
    const next: ReminderSettings = { ...settings, ...patch }
    if (next.minimum > next.maximum) {
      if (patch.minimum !== undefined) {
        next.maximum = next.minimum
      } else {
        next.minimum = next.maximum
      }
    }
    if (next.end <= next.start) {
      setSaveError('结束时间必须晚于开始时间')
      return
    }
    if (next.end - next.start < next.maximum * 30) {
      setSaveError('请延长时段或减少提醒次数')
      return
    }

    const effectiveTimezone =
      patch.timezone ?? (settings.timezone === 'UTC' && browserTimezone !== 'UTC' ? browserTimezone : settings.timezone)

    setSaving(true)
    setSaveError('')
    setSavedNotice('')
    try {
      const updated = await reminderApi.saveSettings({
        enabled: next.enabled,
        timezone: effectiveTimezone,
        start: next.start,
        end: next.end,
        minimum: next.minimum,
        maximum: next.maximum,
        revision: settings.revision,
        receiver: next.receiver,
        desktop: true,
      })
      setSettings({
        ...updated,
        delivery_enabled: settings.delivery_enabled,
      })
      setSavedNotice('已保存并同步到多端')
    } catch (error) {
      const message = apiErrorMessage(error, '保存提醒设置失败，请稍后重试')
      setSaveError(message)
      const status = (error as { status?: number; response?: { status?: number } })?.status
        ?? (error as { response?: { status?: number } })?.response?.status
      if (status === 409) {
        void loadSettings()
      }
    } finally {
      setSaving(false)
    }
  }

  const statusDescription = (() => {
    if (!settings) return ''
    if (settings.delivery_enabled === false) {
      return '服务端暂未开启提醒投递（需在服务端启用 RECORD_REMINDERS_ENABLED）'
    }
    if (settings.receiver) {
      return '手机端已绑定推送，开启后手机与桌面端将同步提醒'
    }
    return '尚未绑定手机推送，开启后将由桌面端在线提醒；在手机端开启通知后可双端协同'
  })()

  return (
    <SettingsLayout
      title="记录提醒"
      description="设置每日提醒时段与频率，在手机与桌面端同步生效。"
      active="/settings/reminders"
    >
      <div className="settings-body">
        <div className="settings-panel overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100 bg-gray-50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                <Icon className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </Icon>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">每日记录提醒</h2>
                <p className="text-sm text-gray-500">在指定时间窗口内随机提醒，当天记录后自动暂停</p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {loading && !settings ? (
              <div className="py-6 text-sm text-gray-500" role="status" aria-live="polite">
                正在加载提醒设置…
              </div>
            ) : loadError && !settings ? (
              <div className="space-y-3" role="alert">
                <p className="text-sm text-red-600">{loadError}</p>
                <Button variant="secondary" onClick={() => void loadSettings()}>
                  重试
                </Button>
              </div>
            ) : settings ? (
              <>
                <label className="flex min-h-11 items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-gray-700">开启每日记录提醒</div>
                    <p className="text-xs text-gray-500 mt-1">{statusDescription}</p>
                  </div>
                  <div className="relative shrink-0">
                    <input
                      type="checkbox"
                      aria-label="开启每日记录提醒"
                      checked={settings.enabled}
                      disabled={saving}
                      onChange={event => void applyUpdate({ enabled: event.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 peer-disabled:opacity-50" />
                  </div>
                </label>

                <div className="pt-4 border-t border-gray-200 grid gap-4 lg:grid-cols-[180px_minmax(0,1fr)] items-center">
                  <div>
                    <div className="text-sm font-medium text-gray-700">提醒时段</div>
                    <p className="text-xs text-gray-500 mt-1">仅在此窗口内安排提醒</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Select
                      placeholder="提醒开始时间"
                      options={START_OPTIONS}
                      value={settings.start}
                      disabled={!settings.enabled || saving}
                      onChange={value => void applyUpdate({ start: Number(value) })}
                      className="flex-1 min-w-0"
                    />
                    <span className="text-sm text-gray-500 shrink-0">至</span>
                    <Select
                      placeholder="提醒结束时间"
                      options={END_OPTIONS}
                      value={settings.end}
                      disabled={!settings.enabled || saving}
                      onChange={value => void applyUpdate({ end: Number(value) })}
                      className="flex-1 min-w-0"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-200 grid gap-4 lg:grid-cols-[180px_minmax(0,1fr)] items-center">
                  <div>
                    <div className="text-sm font-medium text-gray-700">每日提醒次数</div>
                    <p className="text-xs text-gray-500 mt-1">在最少与最多次数之间随机安排</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Select
                      placeholder="每日最少提醒次数"
                      options={COUNT_OPTIONS}
                      value={settings.minimum}
                      disabled={!settings.enabled || saving}
                      onChange={value => void applyUpdate({ minimum: Number(value) })}
                      className="flex-1 min-w-0"
                    />
                    <span className="text-sm text-gray-500 shrink-0">~</span>
                    <Select
                      placeholder="每日最多提醒次数"
                      options={COUNT_OPTIONS}
                      value={settings.maximum}
                      disabled={!settings.enabled || saving}
                      onChange={value => void applyUpdate({ maximum: Number(value) })}
                      className="flex-1 min-w-0"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-gray-700">提醒时区</div>
                    <p className="text-xs text-gray-500 mt-1">当前配置：{settings.timezone}</p>
                  </div>
                  {settings.timezone !== browserTimezone && (
                    <Button
                      variant="secondary"
                      disabled={saving}
                      onClick={() => void applyUpdate({ timezone: browserTimezone })}
                    >
                      同步为浏览器时区（{browserTimezone}）
                    </Button>
                  )}
                </div>

                {saveError && (
                  <p className="text-sm text-red-600" role="alert">
                    {saveError}
                  </p>
                )}

                <div className="pt-4 border-t border-gray-200">
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <Icon className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </Icon>
                    <span>{savedNotice || '设置自动保存，在手机与桌面端同步生效'}</span>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </SettingsLayout>
  )
}
