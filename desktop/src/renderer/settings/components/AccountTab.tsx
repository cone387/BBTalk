import { useEffect, useState } from 'react';
import type { AuthState } from '../../../shared/ipc-types';

interface AccountTabProps {
  authState: AuthState | null;
  loggedIn: boolean;
  apiUrl: string;
  onLogout: () => void;
  onLogin: () => void;
  onOpenWeb: () => void;
}

export function AccountTab({
  authState,
  loggedIn,
  apiUrl,
  onLogout,
  onLogin,
  onOpenWeb,
}: AccountTabProps) {
  const statusTone = authState?.status === 'offline'
    ? 'offline'
    : authState?.status === 'restoring'
      ? 'restoring'
      : loggedIn
        ? 'online'
        : 'signed-out';

  const accountLabel = loggedIn ? (authState?.displayName || authState?.email || '') : '';
  const accountEmail = loggedIn ? (authState?.email || '') : '';
  const statusText = authState?.status === 'offline'
    ? '离线 · 会话已保留'
    : authState?.status === 'restoring'
      ? '恢复登录中…'
      : loggedIn
        ? (accountLabel ? `已登录 · ${accountLabel}` : '已登录')
        : '未登录';

  const avatarChar = accountLabel ? accountLabel.slice(0, 1).toUpperCase() : '';
  const avatarUrl = loggedIn ? (authState?.avatar || '') : '';
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => { setAvatarFailed(false); }, [avatarUrl]);
  const targetUrl = apiUrl || 'https://bbtalk.space';

  return (
    <div className="settings-pane">
      <section className="settings-section">
        <div className="settings-card settings-profile-card">
          <div className={`settings-avatar ${loggedIn ? 'active' : ''}`} aria-hidden={!avatarUrl || avatarFailed}>
            {avatarUrl && !avatarFailed ? (
              <img
                src={avatarUrl}
                alt={accountLabel || '账号头像'}
                className="settings-avatar-img"
                draggable={false}
                onError={() => setAvatarFailed(true)}
              />
            ) : avatarChar || (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="10" cy="7" r="3.5" />
                <path d="M3.5 17c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" />
              </svg>
            )}
          </div>

          <div className="settings-profile-info">
            <div className="settings-profile-name">{accountLabel || (loggedIn ? '已登录账号' : '未登录账号')}</div>
            {accountEmail && accountEmail !== accountLabel && (
              <div className="settings-profile-email settings-account-email" title={accountEmail}>
                {accountEmail}
              </div>
            )}
            <div className="settings-profile-server" title={targetUrl}>{targetUrl}</div>
            <div className="settings-status-row">
              <span className={`settings-dot ${loggedIn ? 'active' : ''} tone-${statusTone}`} />
              <span className="settings-account-status-text">{statusText}</span>
            </div>
          </div>
        </div>
      </section>

      {authState && !authState.persistent && (
        <div className="settings-banner-warn settings-help" role="status">
          系统安全存储不可用，本次登录仅保留到退出应用。
        </div>
      )}

      <section className="settings-section">
        <h2 className="settings-section-title">账号操作</h2>
        <div className="settings-card">
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-title">在浏览器中打开</span>
              <span className="settings-row-desc">访问 Web 端查看完整时间线、搜索与标签管理</span>
            </div>
            <button type="button" className="settings-secondary-btn" onClick={onOpenWeb}>
              打开 Web 端
            </button>
          </div>
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-title">{loggedIn ? '退出当前账号' : '登录 BBTalk'}</span>
              <span className="settings-row-desc">
                {loggedIn ? '退出后将清除本机登录态，草稿仍按账号保留' : '支持浏览器一键授权或邮箱密码登录'}
              </span>
            </div>
            {loggedIn ? (
              <button type="button" className="settings-danger-btn" onClick={onLogout}>退出登录</button>
            ) : (
              <button type="button" className="settings-save-btn" onClick={onLogin}>去登录</button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
