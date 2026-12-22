import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MemoryReviewPanel from '../src/components/MemoryReviewPanel'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  getOnThisDay: vi.fn(),
  getRandom: vi.fn(),
}))

vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }))
vi.mock('../src/services/api/reviewApi', () => ({
  reviewApi: {
    getOnThisDay: mocks.getOnThisDay,
    getRandom: mocks.getRandom,
  },
}))

const sampleA = {
  id: 'uid-a',
  content: '去年今日的一段回忆',
  visibility: 'private' as const,
  tags: [{ id: 't1', name: '生活', color: '#3b82f6' }],
  attachments: [],
  context: {},
  isPinned: false,
  createdAt: '2025-12-18T08:00:00Z',
  updatedAt: '2025-12-18T08:00:00Z',
}

const sampleB = {
  id: 'uid-b',
  content: '随机抽到的另一条灵感',
  visibility: 'private' as const,
  tags: [],
  attachments: [],
  context: {},
  isPinned: false,
  createdAt: '2024-06-10T10:00:00Z',
  updatedAt: '2024-06-10T10:00:00Z',
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.getOnThisDay.mockResolvedValue({ date: '12-18', timezone: 'Asia/Shanghai', items: [sampleA] })
  mocks.getRandom.mockResolvedValueOnce({ items: [sampleA], total: 2 })
    .mockResolvedValueOnce({ items: [sampleB], total: 2 })
})

afterEach(() => cleanup())

describe('MemoryReviewPanel', () => {
  it('renders On This Day records and shuffles Random Walk excluding current record', async () => {
    render(<MemoryReviewPanel />)
    expect((await screen.findAllByText('去年今日的一段回忆')).length).toBeGreaterThanOrEqual(1)

    fireEvent.click(screen.getByRole('button', { name: '换一条' }))
    await waitFor(() => expect(mocks.getRandom).toHaveBeenCalledWith('uid-a'))
    expect(await screen.findByText('随机抽到的另一条灵感')).toBeTruthy()

    fireEvent.click(screen.getByText('随机抽到的另一条灵感'))
    expect(mocks.navigate).toHaveBeenCalledWith('/detail/uid-b')
  })
})
