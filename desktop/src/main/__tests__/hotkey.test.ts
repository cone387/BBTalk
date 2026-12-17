import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  shortcuts: new Map<string, () => void>(),
  unregisterAll: vi.fn(),
  composeVisible: false, showCompose: vi.fn(), hideCompose: vi.fn(),
}));

vi.mock('electron', () => ({
  globalShortcut: {
    register: (accelerator: string, handler: () => void) => { state.shortcuts.set(accelerator, handler); },
    unregisterAll: state.unregisterAll,
  },
}));
vi.mock('../windows/composeWindow', () => ({
  showComposeWindow: state.showCompose,
  hideComposeWindow: state.hideCompose,
  isComposeVisible: () => state.composeVisible,
}));

const fire = (accelerator: string) => state.shortcuts.get(accelerator)!();

beforeEach(async () => {
  vi.resetModules(); vi.clearAllMocks();
  state.shortcuts.clear();
  state.composeVisible = false;
  (await import('../hotkey')).registerHotkeys();
});

it('registers the two global shortcuts', () => {
  expect([...state.shortcuts.keys()].sort()).toEqual(['Alt+B', 'CommandOrControl+Shift+N']);
});

it('opens the compose editor with the dedicated shortcut', () => {
  fire('CommandOrControl+Shift+N');
  expect(state.showCompose).toHaveBeenCalledTimes(1);
  expect(state.hideCompose).not.toHaveBeenCalled();
});

it('toggles the compose editor visibility with Alt+B', () => {
  fire('Alt+B');
  expect(state.showCompose).toHaveBeenCalledTimes(1);
  state.composeVisible = true;
  fire('Alt+B');
  expect(state.hideCompose).toHaveBeenCalledTimes(1);
  expect(state.showCompose).toHaveBeenCalledTimes(1);
});

it('unregisters every shortcut on teardown', async () => {
  const { unregisterHotkeys } = await import('../hotkey');
  unregisterHotkeys();
  expect(state.unregisterAll).toHaveBeenCalledTimes(1);
});
