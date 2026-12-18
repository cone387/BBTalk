/**
 * 桌面端记录提醒轮询与系统通知：
 * 与移动端 Expo Push 双端协同，复用同一套后端提醒计划，不覆盖移动端 receiver。
 */
import { Notification } from 'electron';
import { authEvents, authenticatedFetch, getSubmissionSession } from './auth';
import { addAppLog } from './logger';
import { store } from './store';
import { showComposeWindow } from './windows/composeWindow';
import { startTrayFlash, stopTrayFlash } from './tray';
import type { ReminderSettings, ReminderSettingsInput } from '../shared/ipc-types';

const POLL_INTERVAL_MS = 30_000;
const MAX_SEEN_IDS = 100;

interface DueReminder {
  id: string;
  title: string;
  body: string;
  can_snooze: boolean;
  scheduled: string;
  expires: string;
}

interface DesktopPollResponse {
  delivery_enabled: boolean;
  enabled: boolean;
  completed: boolean;
  due: DueReminder[];
}

let timer: ReturnType<typeof setInterval> | null = null;
let polling = false;
let authListenerAttached = false;

function isDesktopReminderEnabled(): boolean {
  const general = store.get('general');
  return general?.reminderNotificationsEnabled !== false;
}

function getSeenIds(): string[] {
  const saved = store.get('reminders')?.seenIds;
  return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
}

function markSeen(id: string): void {
  const next = [...getSeenIds().filter(item => item !== id), id].slice(-MAX_SEEN_IDS);
  store.set('reminders', { ...store.get('reminders'), seenIds: next });
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  const session = getSubmissionSession();
  if (!session) throw new Error('请先登录');
  const response = await authenticatedFetch('/api/v1/bbtalk/reminders/settings', { method: 'GET' }, session.generation);
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(text || `读取提醒设置失败 (${response.status})`);
  }
  return await response.json() as ReminderSettings;
}

export async function saveReminderSettings(input: ReminderSettingsInput): Promise<ReminderSettings> {
  const session = getSubmissionSession();
  if (!session) throw new Error('请先登录');
  const timezone = input.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const response = await authenticatedFetch(
    '/api/v1/bbtalk/reminders/settings',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enabled: input.enabled,
        timezone,
        start: input.start,
        end: input.end,
        minimum: input.minimum,
        maximum: input.maximum,
        revision: input.revision,
        receiver: input.receiver ?? null,
        desktop: true,
      }),
    },
    session.generation,
  );
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(payload?.detail || `保存提醒设置失败 (${response.status})`);
  }
  const saved = await response.json() as ReminderSettings;
  void pollRemindersNow();
  return saved;
}

export async function snoozeDesktopReminder(pointId: string): Promise<string | null> {
  const session = getSubmissionSession();
  if (!session) return null;
  const response = await authenticatedFetch(
    `/api/v1/bbtalk/reminders/desktop/occurrences/${encodeURIComponent(pointId)}/snooze`,
    { method: 'POST' },
    session.generation,
  );
  if (!response.ok) return null;
  const data = await response.json().catch(() => null) as { result?: string } | null;
  return data?.result ?? null;
}

function showReminderNotification(item: DueReminder): void {
  // 像微信来消息一样闪烁系统托盘图标，点击托盘或打开速记窗口自动停止
  startTrayFlash(`BBTalk · ${item.title || '要 BB 什么吗？'}`);
  try {
    if (!Notification || typeof Notification.isSupported !== 'function' || !Notification.isSupported()) {
      return;
    }
    const options: Electron.NotificationConstructorOptions = {
      title: item.title || '要 BB 什么吗？',
      body: item.body || '小事也行，记一句吧。',
    };
    if (item.can_snooze && process.platform === 'darwin') {
      options.actions = [{ type: 'button', text: '稍后 30 分钟' }];
    }
    const notification = new Notification(options);
    notification.on('click', () => {
      stopTrayFlash();
      showComposeWindow();
    });
    notification.on('action', () => {
      void snoozeDesktopReminder(item.id)
        .then(result => {
          if (result) addAppLog('info', `已推迟桌面记录提醒 (${result})`);
        })
        .catch(error => {
          addAppLog('warn', `推迟记录提醒失败：${error instanceof Error ? error.message : String(error)}`);
        });
    });
    notification.show();
  } catch (error) {
    addAppLog('warn', `弹出桌面记录提醒失败：${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function pollRemindersNow(): Promise<void> {
  if (polling || !isDesktopReminderEnabled()) return;
  const session = getSubmissionSession();
  if (!session) return;
  polling = true;
  try {
    const response = await authenticatedFetch(
      '/api/v1/bbtalk/reminders/desktop/poll',
      { method: 'GET' },
      session.generation,
    );
    if (!response.ok) return;
    const data = await response.json().catch(() => null) as DesktopPollResponse | null;
    if (data?.completed || !data?.enabled) {
      stopTrayFlash();
    }
    if (!data?.delivery_enabled || !data.enabled || data.completed || !Array.isArray(data.due)) {
      return;
    }
    const seen = new Set(getSeenIds());
    for (const item of data.due) {
      if (!item?.id || seen.has(item.id)) continue;
      markSeen(item.id);
      seen.add(item.id);
      showReminderNotification(item);
    }
  } catch {
    // 静默忽略网络抖动，下个周期继续轮询
  } finally {
    polling = false;
  }
}

export function startReminderPoller(): void {
  if (!authListenerAttached) {
    authListenerAttached = true;
    authEvents.on('change', state => {
      if (state.status === 'authenticated') {
        void pollRemindersNow();
      }
    });
  }
  if (!timer) {
    timer = setInterval(() => {
      void pollRemindersNow();
    }, POLL_INTERVAL_MS);
  }
  void pollRemindersNow();
}

export function stopReminderPoller(): void {
  stopTrayFlash();
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
