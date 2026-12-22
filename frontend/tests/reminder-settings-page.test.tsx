import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ReminderSettingsPage from '../src/pages/ReminderSettingsPage'
import type { ReminderSettings } from '../src/services/api/reminderApi'

const boundary = vi.hoisted(() => ({
  navigate: vi.fn(),
  getSettings: vi.fn(),
  saveSettings: vi.fn(),
}))

vi.mock('react-router-dom', () => ({ useNavigate: () => boundary.navigate }))
vi.mock('../src/services/api/reminderApi', () => ({
  reminderApi: {
    getSettings: boundary.getSettings,
    saveSettings: boundary.saveSettings,
  },
}))

const baseSettings: ReminderSettings = {
  enabled: true,
  timezone: 'Asia/Shanghai',
  start: 540,
  end: 1260,
  minimum: 2,
  maximum: 4,
  revision: 3,
  receiver: 'mobile-device-1',
  delivery_enabled: true,
}

beforeEach(() => {
  vi.resetAllMocks()
  boundary.getSettings.mockResolvedValue({ ...baseSettings })
  boundary.saveSettings.mockImplementation(async payload => ({
    enabled: payload.enabled,
    timezone: payload.timezone,
    start: payload.start,
    end: payload.end,
    minimum: payload.minimum,
    maximum: payload.maximum,
    revision: payload.revision + 1,
    receiver: payload.enabled ? payload.receiver : null,
  }))
})

afterEach(() => cleanup())

describe('ReminderSettingsPage', () => {
  it('loads and displays current reminder settings and receiver status', async () => {
    render(<ReminderSettingsPage />)
    expect(await screen.findByText('手机端已绑定推送，开启后手机与桌面端将同步提醒')).toBeTruthy()
    const toggle = screen.getByRole('checkbox', { name: '开启每日记录提醒' }) as HTMLInputElement
    expect(toggle.checked).toBe(true)
    expect(screen.getByText('当前配置：Asia/Shanghai')).toBeTruthy()
  })

  it('shows server delivery disabled hint when delivery_enabled is false', async () => {
    boundary.getSettings.mockResolvedValue({ ...baseSettings, delivery_enabled: false })
    render(<ReminderSettingsPage />)
    expect(await screen.findByText(/服务端暂未开启提醒投递/)).toBeTruthy()
  })

  it('toggles reminders and sends desktop: true so Web can manage schedules', async () => {
    boundary.getSettings.mockResolvedValue({ ...baseSettings, enabled: false, receiver: null })
    render(<ReminderSettingsPage />)
    const toggle = (await screen.findByRole('checkbox', { name: '开启每日记录提醒' })) as HTMLInputElement
    expect(toggle.checked).toBe(false)

    fireEvent.click(toggle)
    await waitFor(() => expect(boundary.saveSettings).toHaveBeenCalledTimes(1))
    expect(boundary.saveSettings).toHaveBeenCalledWith(expect.objectContaining({
      enabled: true,
      revision: 3,
      desktop: true,
    }))
    expect(await screen.findByText('已保存并同步到多端')).toBeTruthy()
  })

  it('adjusts maximum when minimum exceeds maximum and validates invalid time window', async () => {
    render(<ReminderSettingsPage />)
    await screen.findByRole('checkbox', { name: '开启每日记录提醒' })

    const minSelect = screen.getByLabelText('每日最少提醒次数') as HTMLSelectElement
    // Index 5 corresponds to "6 次"
    fireEvent.change(minSelect, { target: { value: '5' } })
    await waitFor(() => expect(boundary.saveSettings).toHaveBeenCalledTimes(1))
    expect(boundary.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({
      minimum: 6,
      maximum: 6,
    }))

    // Selecting start time >= end time (22:00 when end is 21:00) should show validation error without calling API
    const startSelect = screen.getByLabelText('提醒开始时间') as HTMLSelectElement
    fireEvent.change(startSelect, { target: { value: '22' } })
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('结束时间必须晚于开始时间')).toBeTruthy()
    expect(boundary.saveSettings).toHaveBeenCalledTimes(1)
  })

  it('reloads settings on 409 conflict and allows retrying after initial load error', async () => {
    boundary.getSettings.mockRejectedValueOnce(new Error('网络异常'))
    render(<ReminderSettingsPage />)
    expect(await screen.findByText('网络异常')).toBeTruthy()

    boundary.getSettings.mockResolvedValueOnce({ ...baseSettings })
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    const toggle = (await screen.findByRole('checkbox', { name: '开启每日记录提醒' })) as HTMLInputElement

    boundary.saveSettings.mockRejectedValueOnce(Object.assign(new Error('设置已更新，请重新载入'), { status: 409 }))
    boundary.getSettings.mockResolvedValueOnce({ ...baseSettings, revision: 4 })
    fireEvent.click(toggle)
    await waitFor(() => expect(boundary.getSettings).toHaveBeenCalledTimes(3))
    expect(screen.getByText('设置已更新，请重新载入')).toBeTruthy()
  })
})
