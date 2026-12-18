import React from 'react';
import type { DesktopPreferences, HotkeyConfig, ReminderSettings, ThemePreference } from '../../../shared/ipc-types';
import { formatAccelerator } from '../../shared/shortcutFormat';
import { ToggleSwitch } from './ToggleSwitch';

export type HotkeyField = keyof HotkeyConfig;

const DEFAULT_HOTKEY_VALUES: HotkeyConfig = {
  toggleCompose: 'Alt+B',
  newBBTalk: 'CommandOrControl+Shift+N',
};

interface GeneralTabProps {
  apiUrl: string;
  onApiUrlChange: (value: string) => void;
  saved: boolean;
  saveError: string;
  onSaveServer: () => void;
  prefs: DesktopPreferences;
  onUpdatePref: (patch: Partial<Omit<DesktopPreferences, 'hotkeyStatus'>>) => void;
  recordingHotkey: HotkeyField | null;
  onToggleRecordHotkey: (field: HotkeyField) => void;
  onHotkeyKeyDown: (field: HotkeyField, e: React.KeyboardEvent<HTMLButtonElement>) => void;
  onCancelRecordHotkey: () => void;
  loggedIn: boolean;
  reminderSettings: ReminderSettings | null;
  reminderSaving: boolean;
  reminderError: string;
  onUpdateReminder: (patch: Partial<ReminderSettings>) => void;
}

const HOTKEY_ROWS: Array<{ field: HotkeyField; label: string; desc: string }> = [
  { field: 'toggleCompose', label: '打开 / 收起编辑框', desc: '全局快速呼出或隐藏快捷记录窗口' },
  { field: 'newBBTalk', label: '新建碎碎念', desc: '直接拉起并聚焦到输入框' },
];

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
];

export function GeneralTab({
  apiUrl,
  onApiUrlChange,
  saved,
  saveError,
  onSaveServer,
  prefs,
  onUpdatePref,
  recordingHotkey,
  onToggleRecordHotkey,
  onHotkeyKeyDown,
  onCancelRecordHotkey,
  loggedIn,
  reminderSettings,
  reminderSaving,
  reminderError,
  onUpdateReminder,
}: GeneralTabProps) {
  const handleServerKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onSaveServer();
    }
  };

  return (
    <div className="settings-pane">
      {/* 服务器连接 */}
      <section className="settings-section">
        <h2 className="settings-section-title">服务器连接</h2>
        <div className="settings-card">
          <div className="settings-card-body">
            <label className="settings-label" htmlFor="settings-api-url">API 地址</label>
            <div className="settings-inline-form">
              <input
                id="settings-api-url"
                className="settings-input"
                value={apiUrl}
                onChange={(e) => onApiUrlChange(e.target.value)}
                onKeyDown={handleServerKeyDown}
                placeholder="https://bbtalk.space"
                spellCheck={false}
              />
              <button
                type="button"
                className={`settings-save-btn ${saved ? 'saved' : ''}`}
                onClick={onSaveServer}
              >
                {saved ? '已保存 ✓' : '保存设置'}
              </button>
            </div>
            {saveError && <p className="settings-alert" role="alert">{saveError}</p>}
            <p className="settings-help">更换服务器后需要重新登录，原服务器的本地草稿与附件仍会保留。</p>
          </div>
        </div>
      </section>

      {/* 外观与桌面行为 */}
      <section className="settings-section">
        <h2 className="settings-section-title">外观与桌面行为</h2>
        <div className="settings-card">
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-title">外观主题</span>
              <span className="settings-row-desc">切换桌面端配色模式，默认跟随系统深浅色</span>
            </div>
            <div className="settings-segmented" role="group" aria-label="外观主题">
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`settings-seg-btn ${prefs.theme === opt.value ? 'active' : ''}`}
                  aria-pressed={prefs.theme === opt.value}
                  onClick={() => onUpdatePref({ theme: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="settings-row settings-row-interactive">
            <div className="settings-row-info">
              <span className="settings-row-title">开机自动启动</span>
              <span className="settings-row-desc">
                {prefs.autoStartManagedByStore
                  ? '商店版请在 Windows「设置 → 应用 → 启动」中管理开机自启'
                  : '登录系统后自动在后台运行并常驻托盘'}
              </span>
            </div>
            <ToggleSwitch
              checked={prefs.autoStart}
              disabled={Boolean(prefs.autoStartManagedByStore)}
              onChange={(v) => onUpdatePref({ autoStart: v })}
              ariaLabel="开机自动启动"
            />
          </label>

          <label className="settings-row settings-row-interactive">
            <div className="settings-row-info">
              <span className="settings-row-title">发布后自动收起编辑框</span>
              <span className="settings-row-desc">适合快速记下灵感后立即回到当前工作窗口</span>
            </div>
            <ToggleSwitch
              checked={prefs.autoHideAfterPublish}
              onChange={(v) => onUpdatePref({ autoHideAfterPublish: v })}
              ariaLabel="发布后自动收起编辑框"
            />
          </label>

          <label className="settings-row settings-row-interactive">
            <div className="settings-row-info">
              <span className="settings-row-title">发布成功系统通知</span>
              <span className="settings-row-desc">发布完成时在系统通知中心弹出提示</span>
            </div>
            <ToggleSwitch
              checked={prefs.notifyOnPublish}
              onChange={(v) => onUpdatePref({ notifyOnPublish: v })}
              ariaLabel="发布成功系统通知"
            />
          </label>
        </div>
      </section>

      {/* 记录提醒 */}
      <section className="settings-section">
        <h2 className="settings-section-title">记录提醒</h2>
        <div className="settings-card">
          <label className="settings-row settings-row-interactive">
            <div className="settings-row-info">
              <span className="settings-row-title">桌面接收记录提醒</span>
              <span className="settings-row-desc">在线时弹出系统通知提醒记录，与手机推送双端协同互不顶掉</span>
            </div>
            <ToggleSwitch
              checked={prefs.reminderNotificationsEnabled}
              onChange={(v) => onUpdatePref({ reminderNotificationsEnabled: v })}
              ariaLabel="桌面接收记录提醒"
            />
          </label>

          {loggedIn && reminderSettings && (
            <>
              <label className="settings-row settings-row-interactive">
                <div className="settings-row-info">
                  <span className="settings-row-title">开启每日记录提醒</span>
                  <span className="settings-row-desc">
                    {reminderSettings.delivery_enabled === false
                      ? '服务端暂未开启提醒投递'
                      : reminderSettings.receiver
                        ? '手机端已绑定，桌面与手机将同步提醒'
                        : '当前仅桌面端在线提醒，与账号设置同步'}
                  </span>
                </div>
                <ToggleSwitch
                  checked={reminderSettings.enabled}
                  onChange={(v) => onUpdateReminder({ enabled: v })}
                  ariaLabel="开启每日记录提醒"
                />
              </label>

              {reminderSettings.enabled && (
                <>
                  <div className="settings-row">
                    <div className="settings-row-info">
                      <span className="settings-row-title">提醒时段</span>
                      <span className="settings-row-desc">仅在此时间窗口内随机提醒，当天记录后自动暂停</span>
                    </div>
                    <div className="settings-reminder-controls">
                      <select
                        aria-label="提醒开始时间"
                        className="settings-select"
                        disabled={reminderSaving}
                        value={reminderSettings.start}
                        onChange={(e) => onUpdateReminder({ start: Number(e.target.value) })}
                      >
                        {Array.from({ length: 24 }, (_, hour) => (
                          <option key={hour} value={hour * 60}>{`${String(hour).padStart(2, '0')}:00`}</option>
                        ))}
                      </select>
                      <span className="settings-reminder-sep">至</span>
                      <select
                        aria-label="提醒结束时间"
                        className="settings-select"
                        disabled={reminderSaving}
                        value={reminderSettings.end}
                        onChange={(e) => onUpdateReminder({ end: Number(e.target.value) })}
                      >
                        {Array.from({ length: 24 }, (_, i) => i + 1).map(hour => (
                          <option key={hour} value={hour * 60}>{`${String(hour).padStart(2, '0')}:00`}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-info">
                      <span className="settings-row-title">每日提醒次数</span>
                      <span className="settings-row-desc">在最少与最多次数之间随机安排</span>
                    </div>
                    <div className="settings-reminder-controls">
                      <select
                        aria-label="每日最少提醒次数"
                        className="settings-select"
                        disabled={reminderSaving}
                        value={reminderSettings.minimum}
                        onChange={(e) => onUpdateReminder({ minimum: Number(e.target.value) })}
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                          <option key={n} value={n}>{n} 次</option>
                        ))}
                      </select>
                      <span className="settings-reminder-sep">~</span>
                      <select
                        aria-label="每日最多提醒次数"
                        className="settings-select"
                        disabled={reminderSaving}
                        value={reminderSettings.maximum}
                        onChange={(e) => onUpdateReminder({ maximum: Number(e.target.value) })}
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                          <option key={n} value={n}>{n} 次</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              {reminderError && (
                <div className="settings-card-body">
                  <p className="settings-alert" role="alert">{reminderError}</p>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* 输入与快捷键 */}
      <section className="settings-section">
        <h2 className="settings-section-title">输入与快捷键</h2>
        <div className="settings-card">
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-title">发布快捷键</span>
              <span className="settings-row-desc">
                {prefs.submitShortcut === 'enter'
                  ? '按 Enter 直接发布，Shift+Enter 换行'
                  : '按 Ctrl/⌘+Enter 发布，Enter 正常换行'}
              </span>
            </div>
            <div className="settings-segmented" role="group" aria-label="发布快捷键">
              <button
                type="button"
                className={`settings-seg-btn ${prefs.submitShortcut === 'enter' ? 'active' : ''}`}
                aria-pressed={prefs.submitShortcut === 'enter'}
                onClick={() => onUpdatePref({ submitShortcut: 'enter' })}
              >
                Enter
              </button>
              <button
                type="button"
                className={`settings-seg-btn ${prefs.submitShortcut === 'mod+enter' ? 'active' : ''}`}
                aria-pressed={prefs.submitShortcut === 'mod+enter'}
                onClick={() => onUpdatePref({ submitShortcut: 'mod+enter' })}
              >
                Ctrl/⌘+Enter
              </button>
            </div>
          </div>

          {HOTKEY_ROWS.map(({ field, label, desc }) => {
            const isRecording = recordingHotkey === field;
            const registered = prefs.hotkeyStatus?.[field] !== false;
            const currentValue = prefs.hotkeys[field];
            const isCustom = currentValue !== DEFAULT_HOTKEY_VALUES[field];
            return (
              <div key={field} className="settings-row">
                <div className="settings-row-info">
                  <span className="settings-row-title">
                    {label}
                    {!registered && <span className="settings-hotkey-conflict" title="已被其他应用占用">冲突</span>}
                  </span>
                  <span className="settings-row-desc">{isRecording ? '请按下新的组合键，按 Esc 取消录制' : desc}</span>
                </div>
                <div className="settings-hotkey-controls">
                  {isCustom && !isRecording && (
                    <button
                      type="button"
                      className="settings-link-reset"
                      title="恢复默认快捷键"
                      onClick={() => onUpdatePref({ hotkeys: { ...prefs.hotkeys, [field]: DEFAULT_HOTKEY_VALUES[field] } })}
                    >
                      恢复默认
                    </button>
                  )}
                  <button
                    type="button"
                    className={`settings-kbd-btn ${isRecording ? 'recording' : ''}`}
                    onClick={() => onToggleRecordHotkey(field)}
                    onKeyDown={(e) => onHotkeyKeyDown(field, e)}
                    onBlur={() => { if (isRecording) onCancelRecordHotkey(); }}
                  >
                    <kbd className="settings-kbd">
                      {isRecording ? '等待按键…' : formatAccelerator(currentValue)}
                    </kbd>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
