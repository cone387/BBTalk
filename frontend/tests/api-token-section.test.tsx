import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ApiTokenSection from '../src/components/ApiTokenSection'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  revoke: vi.fn(),
}))

vi.mock('../src/services/api/tokenApi', () => ({
  tokenApi: {
    list: mocks.list,
    create: mocks.create,
    revoke: mocks.revoke,
  },
}))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.list.mockResolvedValue([])
  mocks.create.mockResolvedValue({
    id: 10,
    name: 'iOS 快捷指令',
    token_prefix: 'bbt_abcd1234',
    token: 'bbt_abcd1234_secret_full_value',
    created_at: '2026-12-18T08:00:00Z',
    last_used_at: null,
    expires_at: null,
  })
  mocks.revoke.mockResolvedValue(undefined)
})

afterEach(() => cleanup())

describe('ApiTokenSection', () => {
  it('creates a token, displays the secret once, and revokes it', async () => {
    render(<ApiTokenSection />)
    expect(await screen.findByText('暂无个人访问令牌')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('令牌名称'), { target: { value: 'iOS 快捷指令' } })
    fireEvent.click(screen.getByRole('button', { name: '生成令牌' }))

    expect(await screen.findByText('bbt_abcd1234_secret_full_value')).toBeTruthy()
    expect(screen.getByText('iOS 快捷指令')).toBeTruthy()
    expect(mocks.create).toHaveBeenCalledWith('iOS 快捷指令', null)

    fireEvent.click(screen.getByRole('button', { name: '撤销' }))
    await waitFor(() => expect(mocks.revoke).toHaveBeenCalledWith(10))
    expect(screen.queryByText('iOS 快捷指令')).toBeNull()
  })

  it('validates empty token name before calling API', async () => {
    render(<ApiTokenSection />)
    await screen.findByText('暂无个人访问令牌')
    fireEvent.click(screen.getByRole('button', { name: '生成令牌' }))
    expect(screen.getByText('请先填写令牌名称')).toBeTruthy()
    expect(mocks.create).not.toHaveBeenCalled()
  })
})
