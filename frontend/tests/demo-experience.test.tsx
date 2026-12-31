import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DemoBanner from '../src/components/DemoBanner'
import DemoEntryPage from '../src/pages/DemoEntryPage'

const auth = vi.hoisted(() => ({
  getAuthPolicy: vi.fn(),
  getCurrentUser: vi.fn(),
  loginAsDemo: vi.fn(),
  logout: vi.fn(),
}))

vi.mock('../src/services/auth', () => ({
  getAuthPolicy: auth.getAuthPolicy,
  getCurrentUser: auth.getCurrentUser,
  loginAsDemo: auth.loginAsDemo,
  logout: auth.logout,
}))

vi.mock('../src/services/api/preferencesApi', () => ({
  hydrateUserPreferences: vi.fn().mockResolvedValue(null),
}))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  auth.getCurrentUser.mockReturnValue(null)
  auth.getAuthPolicy.mockResolvedValue({
    registration_enabled: false,
    email_code_enabled: false,
    email_verification_required: false,
    password_recovery_enabled: false,
    demo_login_enabled: true,
  })
  auth.loginAsDemo.mockResolvedValue({ success: true })
  auth.logout.mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
})

describe('DemoBanner', () => {
  it('triggers quick lock and logs out without remembering demo email', async () => {
    const onQuickLock = vi.fn()
    render(<DemoBanner onQuickLock={onQuickLock} />)
    expect(screen.getByTestId('demo-mode-banner')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '体验防偷窥锁屏' }))
    expect(onQuickLock).toHaveBeenCalledTimes(1)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '退出体验' }))
    })
    expect(auth.logout).toHaveBeenCalledWith({ rememberEmail: false, redirectTo: '/login' })
  })
})

describe('DemoEntryPage', () => {
  it('auto-triggers demo login for unauthenticated visitors when enabled', async () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <DemoEntryPage authenticated={false} />
      </MemoryRouter>
    )
    await waitFor(() => expect(auth.loginAsDemo).toHaveBeenCalledTimes(1))
  })

  it('shows unavailable state when demo login is disabled', async () => {
    auth.getAuthPolicy.mockResolvedValueOnce({
      registration_enabled: false,
      email_code_enabled: false,
      email_verification_required: false,
      password_recovery_enabled: false,
      demo_login_enabled: false,
    })
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <DemoEntryPage authenticated={false} />
      </MemoryRouter>
    )
    expect(await screen.findByText('当前服务未开启一键 Demo 体验模式。')).toBeTruthy()
    expect(auth.loginAsDemo).not.toHaveBeenCalled()
  })

  it('asks confirmation instead of silently replacing an authenticated personal session', async () => {
    auth.getCurrentUser.mockReturnValue({
      id: 1,
      email: 'alice@bbtalk.space',
      is_demo: false,
    })
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <DemoEntryPage authenticated={true} />
      </MemoryRouter>
    )
    expect(screen.getByText(/alice@bbtalk\.space/)).toBeTruthy()
    expect(auth.loginAsDemo).not.toHaveBeenCalled()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '切换为 Demo 体验账号' }))
    })
    expect(auth.loginAsDemo).toHaveBeenCalledTimes(1)
  })
})
