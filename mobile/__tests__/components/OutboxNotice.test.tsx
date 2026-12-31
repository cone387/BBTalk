(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
jest.mock('react-native', () => ({
  __esModule: true,
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/services/api/bbtalkApi', () => ({ bbtalkApi: {} }));
jest.mock('../../src/services/pendingMedia', () => ({ uploadRetainedMedia: jest.fn() }));
jest.mock('../../src/theme/ThemeContext', () => ({
  useTheme: () => ({ theme: require('../../src/theme/themes').THEMES[0] }),
}));

const mockNavigate = jest.fn();
const mockFocusListeners = new Set<() => void>();
const mockNavigation = {
  navigate: mockNavigate,
  addListener: (event: string, cb: () => void) => {
    if (event === 'focus') mockFocusListeners.add(cb);
    return () => mockFocusListeners.delete(cb);
  },
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
}));

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import OutboxNotice from '../../src/components/OutboxNotice';
import * as outbox from '../../src/services/outbox';
import { clearSession, getSession, setSession } from '../../src/services/session';
import type { QueuedSubmission } from '../../src/services/outbox';

const { create, act } = require('react-test-renderer');

let tree: any;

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

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function mount() {
  await act(async () => {
    tree = create(<OutboxNotice />);
  });
  await settle();
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockFocusListeners.clear();
  await AsyncStorage.clear();
  clearSession();
  setSession('https://outbox.example', 'owner');
});

afterEach(() => {
  act(() => {
    tree?.unmount();
  });
  tree = undefined;
  jest.restoreAllMocks();
});

describe('OutboxNotice unit', () => {
  it('returns null for synced, queued, syncing, and silently retrying entries', async () => {
    await seedOutbox([
      makeEntry({ id: 's1', state: 'synced' }),
      makeEntry({ id: 'q1', state: 'queued', attempts: 0 }),
      makeEntry({ id: 'r1', state: 'queued', attempts: 2, error: '超时', lastError: '超时' }),
      makeEntry({ id: 'u1', state: 'syncing', attempts: 1 }),
    ]);
    await mount();
    expect(tree.toJSON()).toBeNull();
  });

  it('clears state when session is cleared', async () => {
    await seedOutbox([makeEntry({ id: 'f1', state: 'failed', attempts: 3 })]);
    await mount();
    expect(tree.root.findByType('Text').props.children).toBe('1 条记录同步失败 · 点击处理');

    await act(async () => {
      clearSession();
    });
    await settle();
    expect(tree.toJSON()).toBeNull();
  });

  it('counts only actionable items and navigates to Outbox on press', async () => {
    await seedOutbox([
      makeEntry({ id: 's1', state: 'synced' }),
      makeEntry({ id: 'q1', state: 'queued', attempts: 1, error: '重试中' }),
      makeEntry({ id: 'f1', state: 'failed', attempts: 3 }),
      makeEntry({ id: 'c1', state: 'conflict' }),
    ]);
    await mount();
    expect(tree.root.findByType('Text').props.children).toBe('2 条记录同步失败 · 点击处理');

    await act(async () => {
      tree.root.findByType('TouchableOpacity').props.onPress();
    });
    expect(mockNavigate).toHaveBeenCalledWith('Outbox');
  });

  it('formats pure conflict, pure paused, and mixed conflict+paused notices accurately', async () => {
    await seedOutbox([makeEntry({ id: 'c1', state: 'conflict' })]);
    await mount();
    expect(tree.root.findByType('Text').props.children).toBe('1 条记录存在同步冲突 · 点击处理');

    await seedOutbox([makeEntry({ id: 'p1', state: 'queued', paused: true })]);
    await act(async () => {
      mockFocusListeners.forEach(fn => fn());
    });
    await settle();
    expect(tree.root.findByType('Text').props.children).toBe('1 条记录同步已暂停 · 点击处理');

    await seedOutbox([
      makeEntry({ id: 'c1', state: 'conflict' }),
      makeEntry({ id: 'p1', state: 'queued', paused: true }),
    ]);
    await act(async () => {
      mockFocusListeners.forEach(fn => fn());
    });
    await settle();
    expect(tree.root.findByType('Text').props.children).toBe('2 条记录同步需要处理 · 点击处理');
  });

  it('ignores out-of-order stale reads within the same session and clears immediately on account switch', async () => {
    let rejectFirst!: (err: Error) => void;
    let resolveSecond!: (entries: QueuedSubmission[]) => void;
    jest
      .spyOn(outbox, 'listOutbox')
      .mockImplementationOnce(() => new Promise((_res, rej) => { rejectFirst = rej; }))
      .mockImplementationOnce(() => new Promise(res => { resolveSecond = res; }))
      .mockImplementationOnce(() => new Promise(() => {}));

    await mount();
    await act(async () => {
      mockFocusListeners.forEach(fn => fn());
    });
    await act(async () => {
      resolveSecond([makeEntry({ id: 'f1', state: 'failed', attempts: 3 })]);
    });
    await settle();
    expect(tree.root.findByType('Text').props.children).toBe('1 条记录同步失败 · 点击处理');

    // Stale first read rejecting later must not overwrite newer result with error banner
    await act(async () => {
      rejectFirst(new Error('stale error'));
    });
    await settle();
    expect(tree.root.findByType('Text').props.children).toBe('1 条记录同步失败 · 点击处理');

    // Switching to another non-empty account immediately clears the previous account notice before load settles
    await act(async () => {
      setSession('https://outbox.example', 'second_user');
    });
    expect(tree.toJSON()).toBeNull();
  });

  it('retries reading in place on read error and recovers', async () => {
    const spy = jest
      .spyOn(outbox, 'listOutbox')
      .mockRejectedValueOnce(new Error('corrupt'))
      .mockResolvedValueOnce([makeEntry({ id: 'ok', state: 'synced' })]);

    await mount();
    expect(tree.root.findByType('Text').props.children).toBe('无法读取同步状态 · 点击重试');

    await act(async () => {
      tree.root.findByType('TouchableOpacity').props.onPress();
    });
    await settle();

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(tree.toJSON()).toBeNull();
  });
});
