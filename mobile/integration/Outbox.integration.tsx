import React from 'react';
import { AppState } from 'react-native';
import { render, fireEvent, waitFor, act, cleanup } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import OutboxSync from '../src/components/OutboxSync';
import OutboxNotice from '../src/components/OutboxNotice';
import OutboxScreen from '../src/screens/OutboxScreen';
import { enqueueSubmission, listOutbox, drainOutbox, MAX_AUTO_ATTEMPTS } from '../src/services/outbox';
import { apiClient } from '../src/services/api/apiClient';
import { uploadRetainedMedia } from '../src/services/pendingMedia';
import { setSession, clearSession, getSession } from '../src/services/session';
import { setHistoryLocked, setHistoryPrivacyReady } from '../src/services/historyPrivacy';
import { updateSyncConnectivity } from '../src/services/syncConnectivity';
import { xConfirm } from '../src/utils/crossAlert';

let mockNetwork: (state: any) => void;
const mockNavigation = { navigate: jest.fn(), popToTop: jest.fn(), addListener: jest.fn(() => () => {}) };
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: (callback: any) => { mockNetwork = callback; callback({ isConnected: false }); return () => {}; } } }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../src/services/api/apiClient', () => ({ apiClient: { post: jest.fn(), patch: jest.fn(), get: jest.fn() } }));
jest.mock('../src/services/pendingMedia', () => ({ uploadRetainedMedia: jest.fn() }));
jest.mock('../src/config', () => ({ getApiBaseUrl: () => 'https://outbox.example' }));
jest.mock('../src/utils/crossAlert', () => ({ xConfirm: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useFocusEffect: (callback: any) => { const React = require('react'); React.useEffect(callback, [callback]); },
}));
const wire = { uid: 'record', content: '离线保存的记录', visibility: 'private', tags: [], attachments: [], update_time: 'v2' };
const input = () => ({ payload: { content: wire.content, tags: [], attachments: [], visibility: 'private' as const }, pendingMedia: [], sourceDraftKey: `compose_draft:${getSession().scope}` });
beforeEach(async () => {
  jest.clearAllMocks(); await AsyncStorage.clear(); clearSession(); setSession('https://outbox.example', 'owner');
  setHistoryLocked(false); setHistoryPrivacyReady(true); updateSyncConnectivity(false); AppState.currentState = 'active';
  (apiClient.post as jest.Mock).mockReset().mockResolvedValue(wire);
  (apiClient.patch as jest.Mock).mockReset().mockResolvedValue(wire);
  (apiClient.get as jest.Mock).mockReset().mockResolvedValue(wire);
});
afterEach(() => { cleanup(); jest.restoreAllMocks(); });

test('network recovery automatically syncs a durable entry and shows the confirmed receipt', async () => {
  const entry = await enqueueSubmission(input());
  const screen = render(<><OutboxSync /><OutboxScreen /></>);
  await screen.findByText('已保存到本机 · 等待同步');
  expect(apiClient.post).not.toHaveBeenCalled();
  await act(async () => { mockNetwork({ isConnected: true, isInternetReachable: true }); });
  await screen.findByText('已保存到服务器');
  expect((apiClient.post as jest.Mock).mock.calls[0][2]).toEqual({ 'Idempotency-Key': entry.id });
  fireEvent.press(screen.getByText('查看记录'));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('Compose', { editItem: expect.objectContaining({ id: 'record' }) });
});

test('foreground recovery resumes a persisted syncing entry with the original key', async () => {
  const entry = await enqueueSubmission(input());
  await AsyncStorage.setItem(`outbox:${getSession().scope}`, JSON.stringify([{ ...entry, state: 'syncing', attempted: true }]));
  AppState.currentState = 'background';
  const listeners = new Set<(state: any) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, cb) => { listeners.add(cb); return { remove: () => listeners.delete(cb) }; });
  render(<OutboxSync />);
  await act(async () => { mockNetwork({ isConnected: true }); });
  expect(apiClient.post).not.toHaveBeenCalled();
  await act(async () => { AppState.currentState = 'active'; listeners.forEach(fn => fn('active')); });
  await waitFor(async () => expect((await listOutbox())[0].state).toBe('synced'));
  expect((apiClient.post as jest.Mock).mock.calls[0][2]).toEqual({ 'Idempotency-Key': entry.id });
});

test('network recovery during an unfinished request resumes as soon as that attempt settles', async () => {
  let finish!: (reason: unknown) => void;
  (apiClient.post as jest.Mock).mockImplementationOnce(() => new Promise((_resolve, reject) => { finish = reject; }));
  await enqueueSubmission(input()); render(<OutboxSync />);
  await act(async () => { mockNetwork({ isConnected: true }); });
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
  await act(async () => { mockNetwork({ isConnected: false }); mockNetwork({ isConnected: true }); finish(new Error('connection interrupted')); });
  await waitFor(async () => expect((await listOutbox())[0].state).toBe('synced'));
  expect(apiClient.post).toHaveBeenCalledTimes(2);
});

test('conflict screen preserves both versions and only overwrites after confirmation', async () => {
  await enqueueSubmission({ ...input(), recordId: 'record', expectedUpdatedAt: 'v1' });
  (apiClient.patch as jest.Mock).mockRejectedValueOnce({ status: 409, code: 'edit_conflict', current: { ...wire, content: '服务器的新内容' } });
  await drainOutbox();
  const screen = render(<OutboxScreen />);
  await screen.findByText('服务器的新内容');
  expect(screen.getByText(wire.content)).toBeTruthy();
  fireEvent.press(screen.getByText('比较后，使用本机修改更新'));
  expect(apiClient.patch).toHaveBeenCalledTimes(1);
  await act(async () => { updateSyncConnectivity(true); (xConfirm as jest.Mock).mock.calls[0][2](); });
  await screen.findByText('已保存到服务器');
  expect((apiClient.patch as jest.Mock).mock.calls[1][2]).toEqual({ 'If-Match': 'v2' });
  await act(async () => { setHistoryLocked(true); });
  expect(screen.queryByText(wire.content)).toBeNull();
  expect(screen.getByText('同步记录已锁定')).toBeTruthy();
});

test('manual retry prioritizes the selected entry even if connectivity state is stale offline or an older entry fails', async () => {
  await enqueueSubmission({ ...input(), sourceDraftKey: `compose_draft:${getSession().scope}:locked:older`, payload: { ...input().payload, content: '旧的失败项' } });
  const newer = await enqueueSubmission({ ...input(), sourceDraftKey: `compose_draft:${getSession().scope}:locked:newer`, payload: { ...input().payload, content: '新的纯文本记录' } });
  (apiClient.post as jest.Mock).mockImplementation(async (_url: string, body: any) => {
    if (body.content === '旧的失败项') throw new Error('网络连接失败');
    return { ...wire, uid: 'new-record', content: body.content };
  });
  updateSyncConnectivity(false);
  const screen = render(<OutboxScreen />);
  await screen.findByText('新的纯文本记录');
  fireEvent.press(screen.getAllByText('重试同步')[0]);
  await screen.findByText('已保存到服务器');
  const entries = await listOutbox();
  expect(entries.find(item => item.id === newer.id)?.state).toBe('synced');
});

test('outbox screen exposes lastError, attachment size, stop sync, edit queued, and discard controls', async () => {
  const entry = await enqueueSubmission({
    ...input(),
    id: 'stuck_video',
    pendingMedia: [{ id: 'v1', uri: 'file:///clip.mp4', name: 'clip.mp4', mime: 'video/mp4', size: 12 * 1024 * 1024 }],
  });
  await AsyncStorage.setItem(
    `outbox:${getSession().scope}`,
    JSON.stringify([{ ...entry, state: 'queued', attempts: 1, lastError: '上传超时（180秒）', error: '上传超时（180秒）' }]),
  );

  const screen = render(<OutboxScreen />);
  await screen.findByText('clip.mp4');
  expect(screen.getByText('12.0 MB · 待上传')).toBeTruthy();
  expect(screen.getByText('上传超时（180秒）')).toBeTruthy();
  expect(screen.getByText('立即重试')).toBeTruthy();
  expect(screen.getByText('修改记录')).toBeTruthy();

  fireEvent.press(screen.getByText('放弃删除'));
  expect(xConfirm).toHaveBeenCalled();
  await act(async () => { (xConfirm as jest.Mock).mock.calls[0][2](); });
  await screen.findByText('没有待同步记录');
});

test('transient failure stays hidden in OutboxNotice, respects backoff without burning attempts, and only surfaces after exhausting retries', async () => {
  jest.useFakeTimers();
  try {
    (apiClient.post as jest.Mock).mockRejectedValue(new Error('服务暂时不可用'));
    await enqueueSubmission(input());
    const view = render(<><OutboxSync /><OutboxNotice /></>);

    await act(async () => {
      mockNetwork({ isConnected: true, isInternetReachable: true });
      await Promise.resolve();
    });
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));

    // Must not bypass backoff via onOutboxChange / wakeIgnoreBackoff race
    await act(async () => {
      jest.advanceTimersByTime(5_000);
      await Promise.resolve();
    });
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect((await listOutbox())[0]).toMatchObject({ state: 'queued', attempts: 1 });
    expect(view.queryByText(/同步/)).toBeNull();

    // After first 15s backoff, attempt 2 runs and still stays hidden
    await act(async () => {
      jest.advanceTimersByTime(11_000);
      await Promise.resolve();
    });
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(2));
    expect((await listOutbox())[0]).toMatchObject({ state: 'queued', attempts: 2 });
    expect(view.queryByText(/同步/)).toBeNull();

    // After second 45s backoff, attempt 3 exhausts MAX_AUTO_ATTEMPTS -> failed -> notice finally appears
    await act(async () => {
      jest.advanceTimersByTime(46_000);
      await Promise.resolve();
    });
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(MAX_AUTO_ATTEMPTS));
    expect((await listOutbox())[0]).toMatchObject({ state: 'failed', attempts: MAX_AUTO_ATTEMPTS });
    await view.findByText('1 条记录同步失败 · 点击处理');
  } finally {
    jest.useRealTimers();
  }
});

test('manual retry alongside OutboxSync sends exactly once and does not bypass backoff for unrelated entries', async () => {
  (apiClient.post as jest.Mock).mockRejectedValue(new Error('服务仍不可用'));
  // Start OutboxSync online on an empty queue so initial startup kick(true) settles before user clicks manual retry.
  const syncHost = render(<OutboxSync />);
  await act(async () => { mockNetwork({ isConnected: true, isInternetReachable: true }); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  (apiClient.post as jest.Mock).mockClear();

  const futureRetryAt = new Date(Date.now() + 60_000).toISOString();
  await AsyncStorage.setItem(
    `outbox:${getSession().scope}`,
    JSON.stringify([
      {
        ...input(),
        id: 'backed_off_other',
        sourceDraftKey: `compose_draft:${getSession().scope}:locked:other`,
        payload: { ...input().payload, content: '退避中的无关记录' },
        createdAt: new Date().toISOString(),
        state: 'queued',
        attempts: 1,
        nextRetryAt: futureRetryAt,
        error: '上次超时',
        lastError: '上次超时',
      },
      {
        ...input(),
        id: 'manual_target',
        sourceDraftKey: `compose_draft:${getSession().scope}:locked:target`,
        payload: { ...input().payload, content: '手动重试目标' },
        createdAt: new Date().toISOString(),
        state: 'failed',
        attempts: MAX_AUTO_ATTEMPTS,
        error: '上次失败',
        lastError: '上次失败',
      },
    ]),
  );

  const view = render(<OutboxScreen />);
  await view.findByText('手动重试目标');
  expect(apiClient.post).not.toHaveBeenCalled();

  fireEvent.press(view.getByText('重试同步'));
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 30));
  });

  // Must fire exactly once (no double-send race with OutboxSync) and must not touch the backed-off unrelated entry
  expect(apiClient.post).toHaveBeenCalledTimes(1);
  expect((apiClient.post as jest.Mock).mock.calls[0][1].content).toBe('手动重试目标');
  const entries = await listOutbox();
  expect(entries.find(e => e.id === 'manual_target')).toMatchObject({ state: 'queued', attempts: 1 });
  expect(entries.find(e => e.id === 'backed_off_other')).toMatchObject({ state: 'queued', attempts: 1 });
  syncHost.unmount();
});

test('OutboxSync clears backoff timer on unmount and does not bypass backoff on transient iOS inactive-to-active', async () => {
  jest.useFakeTimers();
  try {
    const listeners = new Set<(state: any) => void>();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, cb) => {
      listeners.add(cb);
      return { remove: () => listeners.delete(cb) };
    });
    (apiClient.post as jest.Mock).mockRejectedValue(new Error('临时抖动'));
    await enqueueSubmission(input());

    const view = render(<OutboxSync />);
    await act(async () => {
      mockNetwork({ isConnected: true, isInternetReachable: true });
      await Promise.resolve();
    });
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));

    // Transient iOS inactive -> active (e.g. FaceID / Notification Center) must NOT bypass backoff
    await act(async () => {
      AppState.currentState = 'inactive';
      listeners.forEach(fn => fn('inactive'));
      AppState.currentState = 'active';
      listeners.forEach(fn => fn('active'));
      await Promise.resolve();
    });
    expect(apiClient.post).toHaveBeenCalledTimes(1);

    // Unmounting must cancel the scheduled backoff timer
    view.unmount();
    await act(async () => {
      jest.advanceTimersByTime(60_000);
      await Promise.resolve();
    });
    expect(apiClient.post).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

test('uncertain failed entry hides edit button, warns server may have saved on discard, and blocks discard confirm after privacy lock', async () => {
  const entry = await enqueueSubmission({ ...input(), id: 'uncertain_ui_entry' });
  await AsyncStorage.setItem(
    `outbox:${getSession().scope}`,
    JSON.stringify([
      {
        ...entry,
        state: 'failed',
        attempted: true,
        outcomeUncertain: true,
        attempts: MAX_AUTO_ATTEMPTS,
        error: '响应超时',
        lastError: '响应超时',
      },
    ]),
  );

  const screen = render(<OutboxScreen />);
  await screen.findByText('停止自动提交并核对结果');
  expect(screen.queryByText('修改后重试')).toBeNull();
  expect(screen.queryByText('修改记录')).toBeNull();

  fireEvent.press(screen.getByText('放弃删除'));
  expect(xConfirm).toHaveBeenCalledWith(
    '放弃并删除这条待同步记录？',
    expect.stringContaining('原请求可能已保存到服务器'),
    expect.any(Function),
    undefined,
    expect.any(Object),
  );

  // Privacy lock activates before user taps confirm -> discard must be ignored
  const confirmCallback = (xConfirm as jest.Mock).mock.calls[0][2];
  await act(async () => {
    setHistoryLocked(true);
    confirmCallback();
    await Promise.resolve();
  });
  expect((await listOutbox()).find(item => item.id === entry.id)).toBeTruthy();
});

test('mounted OutboxSync syncs a new text record immediately and honors another entry backoff timer while a heavy video is still uploading', async () => {
  jest.useFakeTimers();
  try {
    let resolveVideo!: (att: any) => void;
    (uploadRetainedMedia as jest.Mock).mockImplementationOnce(
      () => new Promise(resolve => { resolveVideo = resolve; }),
    );
    let textAttempts = 0;
    (apiClient.post as jest.Mock).mockImplementation(async (_url: string, body: any) => {
      if (body.content === '退避重传记录') {
        textAttempts += 1;
        if (textAttempts === 1) throw new Error('短暂超时');
        return { ...wire, uid: 'retried-record', content: body.content };
      }
      return { ...wire, uid: `rec-${body.content}`, content: body.content };
    });

    await enqueueSubmission({
      ...input(),
      id: 'slow_video_sync',
      sourceDraftKey: `compose_draft:${getSession().scope}:locked:video`,
      payload: { ...input().payload, content: '大视频上传' },
      pendingMedia: [{ id: 'vid1', uri: 'file:///heavy.mp4', name: 'heavy.mp4', mime: 'video/mp4', size: 12 * 1024 * 1024 }],
    });
    await enqueueSubmission({
      ...input(),
      id: 'retrying_text_sync',
      sourceDraftKey: `compose_draft:${getSession().scope}:locked:retrying`,
      payload: { ...input().payload, content: '退避重传记录' },
      pendingMedia: [],
    });

    const view = render(<OutboxSync />);
    await act(async () => {
      mockNetwork({ isConnected: true, isInternetReachable: true });
      await Promise.resolve();
    });

    await waitFor(async () => {
      const items = await listOutbox();
      expect(items.find(i => i.id === 'slow_video_sync')?.state).toBe('syncing');
      expect(items.find(i => i.id === 'retrying_text_sync')).toMatchObject({ state: 'queued', attempts: 1 });
    });

    // Enqueue a brand-new text record while the heavy video is still uploading -> must sync immediately!
    await act(async () => {
      await enqueueSubmission({
        ...input(),
        id: 'fast_new_text',
        sourceDraftKey: `compose_draft:${getSession().scope}:locked:fast`,
        payload: { ...input().payload, content: '并发新文本' },
        pendingMedia: [],
      });
      await Promise.resolve();
    });
    await waitFor(async () => {
      const items = await listOutbox();
      expect(items.find(i => i.id === 'fast_new_text')?.state).toBe('synced');
      expect(items.find(i => i.id === 'slow_video_sync')?.state).toBe('syncing');
    });

    // Advance 16s while the heavy video is STILL uploading -> retrying_text_sync must retry on time and succeed!
    await act(async () => {
      jest.advanceTimersByTime(16_000);
      await Promise.resolve();
    });
    await waitFor(async () => {
      const items = await listOutbox();
      expect(items.find(i => i.id === 'retrying_text_sync')?.state).toBe('synced');
      expect(items.find(i => i.id === 'slow_video_sync')?.state).toBe('syncing');
    });

    // Finish the slow video cleanly
    await act(async () => {
      resolveVideo({ uid: 'vid-att', type: 'video', url: '/vid' });
      await Promise.resolve();
    });
    await waitFor(async () => {
      expect((await listOutbox()).find(i => i.id === 'slow_video_sync')?.state).toBe('synced');
    });
    view.unmount();
  } finally {
    jest.useRealTimers();
  }
});
