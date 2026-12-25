import { beforeEach, expect, it, vi } from 'vitest';
import { join } from 'node:path';

const fsState = vi.hoisted(() => ({
  userData: '/mock-user-data',
  existsSync: vi.fn((_target: string) => false),
  renameSync: vi.fn(),
  copyFileSync: vi.fn(),
  unlinkSync: vi.fn(),
}));

const state = vi.hoisted(() => {
  class FakeStore {
    static lastOptions: unknown;
    static savedCompose: unknown;
    data = new Map<string, unknown>();
    options: any;
    constructor(options?: any) {
      this.options = options; FakeStore.lastOptions = options;
      if (FakeStore.savedCompose) this.data.set('compose', structuredClone(FakeStore.savedCompose));
    }
    get(key: string) {
      if (this.data.has(key)) return this.data.get(key);
      return this.options?.defaults?.[key];
    }
    set(key: string, value: unknown) { this.data.set(key, structuredClone(value)); return this; }
  }
  return { FakeStore, options: undefined as any };
});

vi.mock('electron', () => ({ app: { getPath: () => fsState.userData } }));
vi.mock('node:fs', () => ({
  existsSync: fsState.existsSync,
  renameSync: fsState.renameSync,
  copyFileSync: fsState.copyFileSync,
  unlinkSync: fsState.unlinkSync,
}));
vi.mock('electron-store', () => ({ default: state.FakeStore }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  fsState.existsSync.mockReturnValue(false);
  state.FakeStore.lastOptions = undefined;
  state.FakeStore.savedCompose = undefined;
});

it('migrates historical submissions on load without losing drafts, accounts, keys or attachments', async () => {
  const oldPayload = { content: 'saved', post_tags: ' work, life,work, ', attachments: [{ uid: 'file' }], visibility: 'private', context: {} };
  state.FakeStore.savedCompose = {
    draft: 'current draft', drafts: { other: 'other draft' }, uploads: { other: [{ id: 'upload' }] },
    submissions: {
      old: { key: 'pending-key', state: 'pending', payload: oldPayload },
      done: { key: 'done-key', state: 'confirmed', payload: { ...oldPayload, post_tags: '' } },
      native: { key: 'native-key', state: 'pending', payload: { ...oldPayload, tags: ['native'], post_tags: undefined } },
    },
  };
  const { store } = await import('../store');
  const compose = store.get('compose');
  expect(compose).toMatchObject({ draft: 'current draft', drafts: { other: 'other draft' }, uploads: { other: [{ id: 'upload' }] } });
  expect(compose.submissions?.old).toMatchObject({ key: 'pending-key', state: 'pending', receiptCheckRequired: true,
    payload: { content: 'saved', tags: ['work', 'life'], attachments: [{ uid: 'file' }] } });
  expect(compose.submissions?.old.payload).not.toHaveProperty('post_tags');
  expect(compose.submissions?.done.payload.tags).toEqual([]);
  expect(compose.submissions?.native.payload.tags).toEqual(['native']);
  state.FakeStore.savedCompose = compose;
  vi.resetModules();
  expect((await import('../store')).store.get('compose')).toEqual(compose);
});

it('creates the store with bbtalk name, schema defaults, and migrates legacy store file', async () => {
  const legacyPath = join('/mock-user-data', 'chewybbtalk.json');
  const nextPath = join('/mock-user-data', 'bbtalk.json');
  fsState.existsSync.mockImplementation((target: string) => target === legacyPath);
  const { store } = await import('../store');
  expect(fsState.renameSync).toHaveBeenCalledWith(legacyPath, nextPath);
  expect(state.FakeStore.lastOptions).toMatchObject({ name: 'bbtalk' });
  const defaults = (state.FakeStore.lastOptions as any).defaults;
  expect(defaults).toMatchObject({
    auth: { apiUrl: 'https://bbtalk.space', email: '', displayName: '' },
    general: { autoStart: false, theme: 'system', reminderNotificationsEnabled: true },
    compose: { draft: '', visibility: 'private', lastSize: null, outbox: [] },
    ai: { provider: 'noop' },
  });
  expect(store.get('general')).toEqual(defaults.general);
});
