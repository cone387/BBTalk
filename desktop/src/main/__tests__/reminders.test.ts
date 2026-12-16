import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => {
  class MockNotification {
    static supported = true;
    static instances: MockNotification[] = [];
    static isSupported = vi.fn(() => MockNotification.supported);
    handlers = new Map<string, Array<(...args: any[]) => void>>();
    options: any;
    show = vi.fn();
    constructor(options: any) {
      this.options = options;
      MockNotification.instances.push(this);
    }
    on(event: string, cb: (...args: any[]) => void) {
      this.handlers.set(event, [...(this.handlers.get(event) || []), cb]);
      return this;
    }
    emit(event: string, ...args: any[]) {
      this.handlers.get(event)?.forEach(cb => cb(...args));
    }
  }
  return {
    MockNotification,
    data: {} as Record<string, any>,
    session: { scope: 'https://bbtalk.space|u1', generation: 1 } as any,
    fetch: vi.fn(),
    showCompose: vi.fn(),
    authListeners: [] as Array<(s: any) => void>,
    logs: [] as any[],
  };
});

vi.mock('electron', () => ({
  Notification: state.MockNotification,
}));
vi.mock('../store', () => ({
  store: {
    get: (key: string) => state.data[key],
    set: (key: string, value: any) => { state.data[key] = structuredClone(value); },
  },
}));
vi.mock('../auth', () => ({
  getSubmissionSession: () => state.session,
  authenticatedFetch: state.fetch,
  authEvents: {
    on: (_event: string, cb: (s: any) => void) => { state.authListeners.push(cb); },
  },
}));
vi.mock('../windows/composeWindow', () => ({
  showComposeWindow: state.showCompose,
}));
vi.mock('../logger', () => ({
  addAppLog: (...args: any[]) => state.logs.push(args),
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  state.MockNotification.instances.length = 0;
  state.MockNotification.supported = true;
  state.data = { general: { reminderNotificationsEnabled: true } };
  state.session = { scope: 'https://bbtalk.space|u1', generation: 1 };
  state.authListeners.length = 0;
  state.logs.length = 0;
});

afterEach(() => {
  vi.restoreAllMocks();
});

it('shows a native notification once per due reminder id and opens compose on click', async () => {
  state.fetch.mockResolvedValue({
    ok: true,
    json: async () => ({
      delivery_enabled: true,
      enabled: true,
      completed: false,
      due: [{
        id: 'point-1',
        title: '要 BB 什么吗？',
        body: '小事也行，记一句吧。',
        can_snooze: true,
        scheduled: '2026-12-16T08:00:00Z',
        expires: '2026-12-16T08:05:00Z',
      }],
    }),
  });

  const { pollRemindersNow } = await import('../reminders');
  await pollRemindersNow();
  await pollRemindersNow();

  expect(state.MockNotification.instances).toHaveLength(1);
  const notif = state.MockNotification.instances[0];
  expect(notif.show).toHaveBeenCalledTimes(1);
  expect(notif.options).toMatchObject({ title: '要 BB 什么吗？', body: '小事也行，记一句吧。' });

  notif.emit('click');
  expect(state.showCompose).toHaveBeenCalledTimes(1);
  expect(state.data.reminders?.seenIds).toEqual(['point-1']);
});

it('skips polling when desktop reminder notifications are disabled locally', async () => {
  state.data = { general: { reminderNotificationsEnabled: false } };
  const { pollRemindersNow } = await import('../reminders');
  await pollRemindersNow();
  expect(state.fetch).not.toHaveBeenCalled();
});

it('saves reminder settings with desktop=true while preserving mobile receiver', async () => {
  state.fetch
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        enabled: true,
        timezone: 'Asia/Shanghai',
        start: 540,
        end: 1260,
        minimum: 2,
        maximum: 4,
        revision: 2,
        receiver: 'mobile-device-1',
      }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ delivery_enabled: true, enabled: true, completed: false, due: [] }),
    });

  const { saveReminderSettings } = await import('../reminders');
  const saved = await saveReminderSettings({
    enabled: true,
    timezone: 'Asia/Shanghai',
    start: 540,
    end: 1260,
    minimum: 2,
    maximum: 4,
    revision: 1,
    receiver: 'mobile-device-1',
  });

  expect(saved.receiver).toBe('mobile-device-1');
  const [url, init] = state.fetch.mock.calls[0];
  expect(url).toBe('/api/v1/bbtalk/reminders/settings');
  expect(JSON.parse(init.body)).toMatchObject({ desktop: true, receiver: 'mobile-device-1' });
});
