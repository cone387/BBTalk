import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import tagReducer from '../src/store/slices/tagSlice'
import bbtalkReducer from '../src/store/slices/bbtalkSlice'
import TagManagementPage from '../src/pages/TagManagementPage'
import CalendarPage from '../src/pages/CalendarPage'
import { tagApi, bbtalkApi } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  tagApi: {
    getTags: vi.fn(),
    createTag: vi.fn(),
    updateTag: vi.fn(),
    deleteTag: vi.fn(),
    reorderTags: vi.fn(),
  },
  bbtalkApi: {
    getDateCounts: vi.fn(),
    getBBTalks: vi.fn(),
    updateBBTalk: vi.fn(),
    deleteBBTalk: vi.fn(),
  },
}))

function makeStore() {
  return configureStore({
    reducer: {
      tag: tagReducer,
      bbtalk: bbtalkReducer,
    },
  })
}

describe('TagManagementPage & CalendarPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads, creates, and edits tags in TagManagementPage', async () => {
    vi.mocked(tagApi.getTags).mockResolvedValue([
      { id: 't1', name: '日常', color: '#3B82F6', sortOrder: 0, bbtalkCount: 4 },
    ])
    vi.mocked(tagApi.updateTag).mockResolvedValue({
      id: 't1', name: '生活日常', color: '#10B981', sortOrder: 0, bbtalkCount: 4,
    })

    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/settings/tags']}>
          <TagManagementPage />
        </MemoryRouter>
      </Provider>
    )

    expect(await screen.findByText('日常')).toBeTruthy()
    expect(screen.getByText('4 条记录')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '编辑' }))
    const input = screen.getByLabelText('标签名称')
    fireEvent.change(input, { target: { value: '生活日常' } })
    fireEvent.click(screen.getByRole('radio', { name: '颜色 #10B981' }))
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => {
      expect(tagApi.updateTag).toHaveBeenCalledWith('t1', { name: '生活日常', color: '#10B981' })
    })
  })

  it('loads monthly counts and selected day records in CalendarPage', async () => {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const dateKey = `${y}-${m}-10`

    vi.mocked(bbtalkApi.getDateCounts).mockResolvedValue([
      { date: dateKey, count: 2 },
    ])
    vi.mocked(bbtalkApi.getBBTalks).mockResolvedValue({
      totalCount: 1,
      total: 1,
      page: 1,
      page_size: 20,
      has_more: false,
      items: [
        {
          id: 'b1',
          content: '日历回顾里的一条碎碎念',
          visibility: 'private',
          tags: [],
          attachments: [],
          context: {},
          isPinned: false,
          commentCount: 0,
          createdAt: `${dateKey}T10:00:00Z`,
          updatedAt: `${dateKey}T10:00:00Z`,
        },
      ],
    })

    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/calendar']}>
          <CalendarPage />
        </MemoryRouter>
      </Provider>
    )

    expect(await screen.findByText('2 条')).toBeTruthy()
    expect(screen.getByText('1 天')).toBeTruthy()
    expect(await screen.findByText('日历回顾里的一条碎碎念')).toBeTruthy()
  })
})
