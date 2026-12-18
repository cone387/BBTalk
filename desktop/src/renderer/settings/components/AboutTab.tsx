import type { UpdateState } from '../../../shared/ipc-types';

interface AboutTabProps {
  logoUrl: string;
  version: string;
  updateState: UpdateState;
  onCheckUpdate: () => void;
  onOpenReleases: () => void;
  onOpenPrivacy: () => void;
  onOpenSupport: () => void;
  onExportLogs: () => void;
  exportNotice?: string;
}

export function AboutTab({
  logoUrl,
  version,
  updateState,
  onCheckUpdate,
  onOpenReleases,
  onOpenPrivacy,
  onOpenSupport,
  onExportLogs,
  exportNotice,
}: AboutTabProps) {
  const isBusy = ['checking', 'downloading', 'installing', 'unsupported'].includes(updateState.status);

  const actionText =
    updateState.status === 'downloaded'
      ? '保存草稿并重启安装'
      : updateState.status === 'available'
        ? '下载更新'
        : updateState.status === 'checking'
          ? '正在检查…'
          : updateState.status === 'downloading'
            ? '正在下载…'
            : updateState.status === 'installing'
              ? '正在保存并安装…'
              : '检查更新';

  const statusText =
    updateState.message ||
    (updateState.status === 'current'
      ? '当前已是最新版本'
      : updateState.status === 'downloaded'
        ? `v${updateState.version} 已就绪，安装后将重新打开应用。`
        : updateState.status === 'downloading'
          ? `正在下载 v${updateState.version} · ${Math.floor(updateState.percent || 0)}%`
          : '启动后自动检查并下载更新，安装前会征求你的操作。');

  return (
    <div className="settings-pane">
      <div className="settings-card settings-about">
        <div className="settings-about-icon-wrap">
          <img src={logoUrl} alt="BBTalk" width="56" height="56" draggable={false} />
        </div>
        <div className="settings-about-title">BBTalk Desktop</div>
        <div className="settings-about-version">Desktop {version && `v${version}`}</div>
        <div className="settings-about-desc">轻量常驻桌面端，随时捕捉一闪而过的灵感</div>
      </div>

      <section className="settings-section">
        <h2 className="settings-section-title">软件更新</h2>
        <div className="settings-card">
          <div className="settings-card-body settings-update-box">
            <p role="status" className="settings-help settings-update-status">
              {statusText}
            </p>
            {updateState.status === 'downloading' && (
              <progress className="settings-progress" aria-label="更新下载进度" value={updateState.percent || 0} max={100} />
            )}
            {updateState.status !== 'store' && (
              <div className="settings-update-actions">
                <button
                  type="button"
                  className="settings-update-btn"
                  onClick={onCheckUpdate}
                  disabled={isBusy}
                >
                  {actionText}
                </button>
                <button
                  type="button"
                  className="settings-clear-btn"
                  onClick={onOpenReleases}
                >
                  打开桌面下载页
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="settings-section">
        <h2 className="settings-section-title">帮助与合规</h2>
        <div className="settings-card">
          <div className="settings-card-body settings-update-box">
            <div className="settings-update-actions">
              <button type="button" className="settings-clear-btn" onClick={onOpenPrivacy}>
                隐私政策
              </button>
              <button type="button" className="settings-clear-btn" onClick={onOpenSupport}>
                问题反馈与支持
              </button>
              <button type="button" className="settings-clear-btn" onClick={onExportLogs}>
                导出诊断日志
              </button>
            </div>
            {exportNotice && (
              <p role="status" className="settings-help settings-update-status">
                {exportNotice}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
