import React from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import OutboxNotice from '../src/components/OutboxNotice';
import * as outbox from '../src/services/outbox';
import { clearSession, getSession, setSession } from '../src/services/session';
import type { QueuedSubmission } from '../src/services/outbox';

const mockNavigate = jest.fn();
const mockFocusListeners = new Set<() => void>();
const mockNavigation = {
  navigate: mockNavigate,
  addListener: (event: string, cb: () => void) => {
    if (event === 'focus') mockFocusListeners.add(cb);
    return () => mockFocusListeners.delete(cb);
  },
};

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
}));

function makeEntry(overrides: Partial<QueuedSubmission> = {}): QueuedSubmission {
  return {
    id: `entry_${Math.random().toString(36).slice(2)}`,
    payload: { content: '测试记录', visibility: 'private', tags: [], attachments: [] },
    pendingMedia: [],
    sourceDraftKey: `compose_draft:${getSession().scope}`,
    state: 'synced',
    createdAt: new Date().toISOString(),
    attempts: 0,
    ...overrides,
  };
}

async function seedOutbox(entries: QueuedSubmission[]) {
  await AsyncStorage.setItem(`outbox:${getSession().scope}`, JSON.stringify(entries));
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockFocusListeners.clear();
  await AsyncStorage.clear();
  clearSession();
  setSession('https://outbox.example', 'owner');
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
});

test('renders nothing when outbox only contains synced receipts', async () => {
  await seedOutbox([
    makeEntry({ id: 's1', state: 'synced' }),
    makeEntry({ id: 's2', state: 'synced' }),
  ]);

  const view = render(<OutboxNotice />);
  await waitFor(() => expect(view.toJSON()).toBeNull());
  expect(view.queryByText(/已保存到服务器/)).toBeNull();
});

test('stays hidden while entries are queued, syncing, or silently retrying within auto-attempt limit', async () => {
  await seedOutbox([
    makeEntry({ id: 'q0', state: 'queued', attempts: 0 }),
    makeEntry({ id: 's0', state: 'syncing', attempts: 0 }),
    makeEntry({
      id: 'retry1',
      state: 'queued',
      attempts: 1,
      error: '网络超时',
      lastError: '网络超时',
      nextRetryAt: new Date(Date.now() + 15_000).toISOString(),
    }),
    makeEntry({
      id: 'retry2',
      state: 'syncing',
      attempts: 2,
      error: '服务暂不可用',
      lastError: '服务暂不可用',
    }),
  ]);

  const view = render(<OutboxNotice />);
  await waitFor(() => expect(view.toJSON()).toBeNull());
  expect(view.queryByText(/同步/)).toBeNull();
});

test('shows only actionable failure count and navigates to Outbox on press', async () => {
  await seedOutbox([
    makeEntry({ id: 'synced1', state: 'synced' }),
    makeEntry({ id: 'retrying1', state: 'queued', attempts: 1, error: '网络超时' }),
    makeEntry({ id: 'failed1', state: 'failed', attempts: 3, error: '网络超时' }),
    makeEntry({ id: 'failed2', state: 'failed', attempts: 1, error: '正文过长' }),
  ]);

  const view = render(<OutboxNotice />);
  const notice = await view.findByText('2 条记录同步失败 · 点击处理');
  fireEvent.press(notice);
  expect(mockNavigate).toHaveBeenCalledWith('Outbox');
});

test('shows dedicated copy when actionable entries are all conflicts or all paused', async () => {
  await seedOutbox([makeEntry({ id: 'c1', state: 'conflict' })]);
  const conflictView = render(<OutboxNotice />);
  await conflictView.findByText('1 条记录存在同步冲突 · 点击处理');
  conflictView.unmount();

  await seedOutbox([makeEntry({ id: 'p1', state: 'queued', paused: true })]);
  const pausedView = render(<OutboxNotice />);
  await pausedView.findByText('1 条记录同步已暂停 · 点击处理');
});

test('retries reading in place when storage read fails instead of navigating away', async () => {
  const spy = jest
    .spyOn(outbox, 'listOutbox')
    .mockRejectedValueOnce(new Error('storage corrupted'))
    .mockResolvedValueOnce([makeEntry({ id: 'ok', state: 'synced' })]);

  const view = render(<OutboxNotice />);
  const retryBtn = await view.findByText('无法读取同步状态 · 点击重试');
  fireEvent.press(retryBtn);

  expect(mockNavigate).not.toHaveBeenCalled();
  await waitFor(() => expect(view.toJSON()).toBeNull());
  expect(spy).toHaveBeenCalledTimes(2);
});

test('updates on session switch and ignores stale session rejection without flashing error', async () => {
  let rejectOld!: (err: Error) => void;
  const oldSession = getSession();
  jest.spyOn(outbox, 'listOutbox').mockImplementation(session => {
    if (session === oldSession) {
      return new Promise((_resolve, reject) => {
        rejectOld = reject;
      });
    }
    return Promise.resolve([makeEntry({ id: 'other_failed', state: 'failed', attempts: 3 })]);
  });

  const view = render(<OutboxNotice />);
  await act(async () => {
    setSession('https://outbox.example', 'other');
    rejectOld(new Error('账号已切换，请重新登录'));
  });

  await view.findByText('1 条记录同步失败 · 点击处理');
  expect(view.queryByText(/无法读取同步状态/)).toBeNull();
});
