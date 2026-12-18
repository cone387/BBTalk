import { useState, useEffect } from 'react';
import { subscribeThemeSync } from '../shared/theme';
import logoUrl from '../../../resources/icon.png';

const DEFAULT_SERVER = 'https://bbtalk.space';

export function LoginWindow() {
  const [apiUrl, setApiUrl] = useState(DEFAULT_SERVER);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordMode, setPasswordMode] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<'browser' | 'password' | null>(null);
  const [success, setSuccess] = useState(false);
  const [windowFocused, setWindowFocused] = useState(true);

  useEffect(() => subscribeThemeSync(), []);

  useEffect(() => {
    const onFocus = () => setWindowFocused(true);
    const onBlur = () => setWindowFocused(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void window.desktop.login.hide();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    let savedServer: string | undefined;
    const updateServer = (value: string) => {
      if (!active || value === savedServer) return;
      savedServer = value;
      setApiUrl(value);
      if (value.trim() && value.trim() !== DEFAULT_SERVER) {
        setShowServerConfig(true);
      }
    };
    const unsubscribe = window.desktop.auth.onStateChanged(state => updateServer(state.apiUrl));
    void window.desktop.compose.getApiUrl().then(value => {
      // A settings change may arrive before this initial IPC response.
      if (savedServer === undefined) updateServer(value);
    }).catch(() => { if (active) setError('无法读取服务器设置，请重新打开登录窗口'); });
    return () => { active = false; unsubscribe(); };
  }, []);

  const signIn = async (mode: 'browser' | 'password') => {
    setPending(mode); setError('');
    try {
      const result = mode === 'browser' ? await window.desktop.auth.browserLogin(apiUrl)
        : await window.desktop.auth.login(email.trim(), password, apiUrl);
      if (result.ok) { setSuccess(true); setTimeout(() => window.desktop.login.hide(), 800); }
      else setError(result.error || '登录失败');
    } catch (e) { setError(e instanceof Error ? e.message : '登录失败'); }
    finally { setPending(null); }
  };

  return (
    <div className={`login-root ${windowFocused ? 'focused' : ''}`}>
      <header className="login-titlebar">
        <span className="login-title">登录 BBTalk</span>
        <div className="login-titlebar-spacer" />
        <button className="login-close-btn" onClick={() => window.desktop.login.hide()} aria-label="关闭" title="关闭 (Esc)">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M2 2l8 8M10 2l-8 8" />
          </svg>
        </button>
      </header>

      <main className="login-body">
        <div className="login-brand">
          <img src={logoUrl} width="48" height="48" alt="BBTalk" className="login-logo-img" draggable={false} />
          <div className="login-brand-sub">连接你的 BBTalk 空间</div>
        </div>

        {showServerConfig && (
          <div className="login-field-group">
            <div className="login-label-row">
              <label className="login-label" htmlFor="server">服务器地址</label>
              {apiUrl.trim() !== DEFAULT_SERVER && !pending && (
                <button type="button" className="login-reset-link" onClick={() => setApiUrl(DEFAULT_SERVER)}>
                  恢复默认
                </button>
              )}
            </div>
            <input
              id="server"
              className="login-field"
              value={apiUrl}
              disabled={!!pending}
              onChange={e => setApiUrl(e.target.value)}
              placeholder="https://your-server.com"
              spellCheck={false}
            />
          </div>
        )}

        <button className="login-submit" disabled={!!pending || success} onClick={() => signIn('browser')}>
          {pending === 'browser' ? '等待浏览器授权…' : '通过浏览器登录'}
        </button>
        <p className="login-help">使用网页账号登录或注册，授权后自动返回。</p>

        {pending === 'browser' && (
          <button type="button" className="login-secondary" onClick={() => window.desktop.auth.cancelBrowserLogin()}>
            取消登录
          </button>
        )}

        <div className="login-divider">
          <button
            type="button"
            className="login-secondary"
            disabled={!!pending}
            onClick={() => setPasswordMode(value => !value)}
          >
            {passwordMode ? '收起密码登录' : '使用邮箱密码登录'}
          </button>
          <span className="login-divider-dot" aria-hidden="true">·</span>
          <button
            type="button"
            className="login-secondary login-server-toggle"
            disabled={!!pending}
            onClick={() => setShowServerConfig(value => !value)}
          >
            {showServerConfig ? '收起服务器' : '自托管服务器'}
          </button>
        </div>

        {passwordMode && (
          <div className="login-password-panel">
            <input
              className="login-field"
              aria-label="邮箱"
              placeholder="邮箱"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
            />
            <div className="login-password-wrap">
              <input
                className="login-field login-password-input"
                aria-label="密码"
                placeholder="密码"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && !pending && email.trim() && password) {
                    void signIn('password');
                  }
                }}
              />
              <button
                type="button"
                className="login-eye-btn"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                onClick={() => setShowPassword(v => !v)}
              >
                {showPassword ? (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" />
                    <path d="M1 1l22 22" />
                  </svg>
                ) : (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
            <button
              className="login-submit"
              disabled={!!pending || success || !email.trim() || !password}
              onClick={() => signIn('password')}
            >
              {pending === 'password' ? '登录中…' : '密码登录'}
            </button>
          </div>
        )}

        {error && <div className="login-error" role="alert">{error}</div>}
        {success && <div className="login-success" role="status">登录成功</div>}
      </main>
    </div>
  );
}
