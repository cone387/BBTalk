import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const boundary = vi.hoisted(() => ({ initAuth: vi.fn(), token: 'token' as string | null, getPreferences: vi.fn() }));
vi.mock('../src/services/api/welcomeApi', () => ({ welcomeApi: { next: async () => ({ quote: null }) } }));
vi.mock('../src/services/api/preferencesApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/api/preferencesApi')>();
  actual.preferencesApi.get = boundary.getPreferences;
  return actual;
});
vi.mock('../src/services/auth', () => ({
  initAuth: boundary.initAuth,
  getCurrentUser: () => null,
  getAccessToken: () => boundary.token,
  refreshAccessToken: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('../src/pages/BBTalkPage', () => ({ default: () => <div>私有主页</div> }));
vi.mock('../src/pages/LandingPage', () => ({ default: () => <div>产品介绍页</div> }));
vi.mock('../src/pages/PublicBBTalkPage', () => ({ default: () => <div>公开主页</div> }));
vi.mock('../src/pages/BBTalkDetailPage', () => ({ default: () => <div>详情页</div> }));
vi.mock('../src/pages/LoginPage', () => ({ default: () => <div>登录页</div> }));
vi.mock('../src/pages/DesktopAuthorizePage', () => ({ default: () => <div>桌面授权页</div> }));
vi.mock('../src/pages/PrivacyLockPage', () => ({ default: () => <div>锁定页</div> }));
vi.mock('../src/pages/SettingsPage', () => ({ default: () => <div>设置页</div> }));
vi.mock('../src/pages/PrivacySettingsPage', () => ({ default: () => <div>隐私设置页</div> }));
vi.mock('../src/pages/StorageSettingsPage', () => ({ default: () => <div>存储设置页</div> }));
vi.mock('../src/pages/S3ConfigListPage', () => ({ default: () => <div>S3配置页</div> }));
vi.mock('../src/pages/DataManagementPage', () => ({ default: () => <div>数据管理页</div> }));
vi.mock('../src/pages/StatusPage', () => ({ default: () => <div>状态页</div> }));

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.className = '';
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.accent;
  boundary.token = 'token';
  boundary.initAuth.mockResolvedValue(true);
  boundary.getPreferences.mockRejectedValue(new Error('offline'));
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { value: vi.fn(), configurable: true });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  history.pushState({}, '', '/');
  delete (window as { __POWERED_BY_WUJIE__?: boolean }).__POWERED_BY_WUJIE__;
});

async function mountApp() {
  const { default: App } = await import('../src/App');
  return render(<App />);
}

describe('authentication bootstrap', () => {
  it('waits for the auth probe before rendering the private home', async () => {
    let finish!: (value: boolean) => void;
    boundary.initAuth.mockReturnValue(new Promise<boolean>(resolve => { finish = resolve; }));
    const view = await mountApp();
    expect(view.getByText('加载中...')).toBeTruthy();
    expect(boundary.initAuth).toHaveBeenCalledTimes(1);
    await waitFor(() => finish(true));
    expect(await view.findByText('私有主页')).toBeTruthy();
  });

  it('shows the product page to anonymous homepage visitors', async () => {
    boundary.initAuth.mockResolvedValue(false);
    const view = await mountApp();
    expect(await view.findByText('产品介绍页')).toBeTruthy();
    expect(view.queryByText('私有主页')).toBeNull();
  });

  it('treats an auth probe crash as signed out', async () => {
    boundary.initAuth.mockRejectedValue(new Error('token 解析失败'));
    const view = await mountApp();
    expect(await view.findByText('产品介绍页')).toBeTruthy();
  });

  it('waits for cloud theme hydration before rendering private home when local theme storage is empty', async () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: query === '(prefers-color-scheme: dark)',
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
    try {
      let resolvePrefs!: (value: {
        privacy_enabled: boolean
        privacy_timeout_minutes: number
        show_privacy_countdown: boolean
        theme_mode: 'light' | 'dark' | 'system'
        theme_accent: 'blue' | 'green' | 'rose' | 'orange'
      }) => void;
      boundary.getPreferences.mockReturnValue(new Promise(resolve => { resolvePrefs = resolve; }));

      const view = await mountApp();
      await waitFor(() => expect(boundary.getPreferences).toHaveBeenCalledTimes(1));
      // Still on loading state while waiting for initial cloud theme in incognito/clean storage
      expect(view.queryByText('私有主页')).toBeNull();
      expect(document.documentElement.classList.contains('dark')).toBe(true);

      resolvePrefs({
        privacy_enabled: true,
        privacy_timeout_minutes: 5,
        show_privacy_countdown: true,
        theme_mode: 'light',
        theme_accent: 'blue',
      });

      expect(await view.findByText('私有主页')).toBeTruthy();
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(localStorage.getItem('bbtalk_theme_mode')).toBe('light');
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('trusts the host app in wujie micro-frontend mode without probing', async () => {
    (window as { __POWERED_BY_WUJIE__?: boolean }).__POWERED_BY_WUJIE__ = true;
    const view = await mountApp();
    expect(await view.findByText('私有主页')).toBeTruthy();
    expect(boundary.initAuth).not.toHaveBeenCalled();
  });
});

describe('routing', () => {
  it('serves the fixed product URL without authentication, even in a locked session', async () => {
    boundary.initAuth.mockReturnValue(new Promise(() => {}));
    localStorage.setItem('bbtalk_privacy_mode', 'true');
    history.pushState({}, '', '/about');
    const view = await mountApp();
    expect(await view.findByText('产品介绍页')).toBeTruthy();
    expect(boundary.initAuth).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/about');
    expect(view.queryByText('私有主页')).toBeNull();
  });

  it.each([true, false])('routes the application entry according to authentication (%s)', async authenticated => {
    boundary.initAuth.mockResolvedValue(authenticated);
    history.pushState({}, '', '/app');
    const view = await mountApp();
    expect(await view.findByText(authenticated ? '私有主页' : '登录页')).toBeTruthy();
    expect(window.location.pathname).toBe(authenticated ? '/' : '/login');
  });

  it('keeps the application entry behind the privacy lock only when authenticated, and redirects stale locks to login when signed out', async () => {
    boundary.initAuth.mockResolvedValue(true);
    localStorage.setItem('bbtalk_privacy_mode', 'true');
    history.pushState({}, '', '/app');
    const authView = await mountApp();
    expect(await authView.findByText('锁定页')).toBeTruthy();
    expect(authView.queryByText('私有主页')).toBeNull();
    authView.unmount();

    vi.resetModules();
    boundary.initAuth.mockResolvedValue(false);
    boundary.token = null;
    localStorage.setItem('bbtalk_privacy_mode', 'true');
    localStorage.setItem('bbtalk_privacy_timestamp', '123');
    history.pushState({}, '', '/');
    const expiredView = await mountApp();
    expect(await expiredView.findByText('登录页')).toBeTruthy();
    expect(window.location.pathname).toBe('/login');
    expect(localStorage.getItem('bbtalk_privacy_mode')).toBeNull();
    expect(localStorage.getItem('bbtalk_privacy_timestamp')).toBeNull();
  });
  it('sends a locked authenticated login visit to unlock without a return URL', async () => {
    localStorage.setItem('bbtalk_privacy_mode', 'true');
    history.pushState({}, '', '/login');
    const view = await mountApp();
    expect(await view.findByText('锁定页')).toBeTruthy();
    expect(window.location.pathname).toBe('/locked');
    expect(window.location.search).toBe('');
  });
  it.each([
    ['/login', '/', '私有主页'],
    ['/login?next=https%3A%2F%2Fevil.example', '/', '私有主页'],
    ['/login?next=%2Fdesktop%2Fauthorize%3Fstate%3Dabc', '/desktop/authorize', '桌面授权页'],
  ])('redirects an authenticated visit to %s', async (path, destination, marker) => {
    history.pushState({}, '', path);
    const view = await mountApp();
    expect(await view.findByText(marker)).toBeTruthy();
    expect(window.location.pathname).toBe(destination);
    expect(view.queryByText('登录页')).toBeNull();
    if (destination === '/desktop/authorize') expect(window.location.search).toBe('?state=abc');
  });

  it('allows authenticated login redirects to desktop authorize even when privacy locked', async () => {
    localStorage.setItem('bbtalk_privacy_mode', 'true');
    history.pushState({}, '', '/login?next=%2Fdesktop%2Fauthorize%3Fstate%3Dabc');
    const view = await mountApp();
    expect(await view.findByText('桌面授权页')).toBeTruthy();
    expect(window.location.pathname).toBe('/desktop/authorize');
    expect(window.location.search).toBe('?state=abc');
    expect(localStorage.getItem('bbtalk_privacy_mode')).toBe('true');
    expect(view.queryByText('锁定页')).toBeNull();
  });

  it('serves public routes to anonymous visitors', async () => {
    boundary.initAuth.mockResolvedValue(false);
    history.pushState({}, '', '/public');
    let view = await mountApp();
    expect(await view.findByText('公开主页')).toBeTruthy();
    view.unmount();

    history.pushState({}, '', '/detail/abc');
    view = await mountApp();
    expect(await view.findByText('详情页')).toBeTruthy();
    view.unmount();

    history.pushState({}, '', '/desktop/authorize');
    view = await mountApp();
    expect(await view.findByText('桌面授权页')).toBeTruthy();
    view.unmount();

    history.pushState({}, '', '/locked');
    view = await mountApp();
    expect(await view.findByText('登录页')).toBeTruthy();
    expect(window.location.pathname).toBe('/login');
  });

  it('maps every settings route to its page for authenticated users', async () => {
    const routes: Array<[string, RegExp]> = [
      ['/', /私有主页/],
      ['/settings', /设置页/],
      ['/settings/privacy', /隐私设置页/],
      ['/settings/storage', /存储设置页/],
      ['/settings/storage/s3', /S3配置页/],
      ['/settings/data', /数据管理页/],
      ['/settings/status', /状态页/],
      ['/bbtalk/z9', /详情页/],
      ['/locked', /锁定页/],
    ];
    for (const [path, marker] of routes) {
      history.pushState({}, '', path);
      const view = await mountApp();
      expect(await view.findByText(marker)).toBeTruthy();
      view.unmount();
    }
  });

  it('redirects anonymous visitors away from nested settings routes', async () => {
    boundary.initAuth.mockResolvedValue(false);
    for (const path of ['/settings', '/settings/privacy', '/settings/storage', '/settings/storage/s3', '/settings/data', '/settings/status']) {
      history.pushState({}, '', path);
      const view = await mountApp();
      expect(await view.findByText('登录页')).toBeTruthy();
      view.unmount();
    }
  });
});

describe('privacy gate', () => {
  it('redirects private routes when locked, while allowing desktop authorize without unlocking privacy mode', async () => {
    localStorage.setItem('bbtalk_privacy_mode', 'true');
    history.pushState({}, '', '/settings');
    const view = await mountApp();
    await waitFor(() => expect(window.location.pathname).toBe('/locked'));
    expect(await view.findByText('锁定页')).toBeTruthy();
    view.unmount();

    history.pushState({}, '', '/desktop/authorize?client_id=abc');
    const second = await mountApp();
    expect(await second.findByText('桌面授权页')).toBeTruthy();
    expect(window.location.pathname).toBe('/desktop/authorize');
    expect(window.location.search).toBe('?client_id=abc');
    expect(localStorage.getItem('bbtalk_privacy_mode')).toBe('true');
  });

  it('does not redirect when the lock page is already active, and redirects to login immediately if session expires in background', async () => {
    localStorage.setItem('bbtalk_privacy_mode', 'true');
    history.pushState({}, '', '/locked');
    const view = await mountApp();
    expect(await view.findByText('锁定页')).toBeTruthy();
    expect(window.location.pathname).toBe('/locked');

    // Simulate background 401 refresh expiry clearing token and rotating session scope
    const { rotateAuthSession } = await import('../src/services/authSessionScope');
    boundary.token = null;
    localStorage.removeItem('bbtalk_privacy_mode');
    rotateAuthSession();
    expect(await view.findByText('登录页')).toBeTruthy();
    expect(window.location.pathname).toBe('/login');
  });
});
