/**
 * electron-store 封装 + 类型约束。
 */
import Store from 'electron-store';
import { migrateComposeV1 } from './migrations/composeV1';
import type { SubmissionIntent, ThemePreference, UploadItem } from '../shared/ipc-types';

export interface WindowBoundsState {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface SettingsSchema {
  windows?: Partial<Record<'compose' | 'settings' | 'login' | 'preview', WindowBoundsState>>;
  auth: {
    apiUrl: string;
    email: string;
    displayName: string;
    avatar?: string;
    username?: string;
    userId?: string;
    refreshToken?: string;
    encryptedRefreshToken?: string;
  };
  general: {
    autoStart: boolean;
    theme?: ThemePreference;
    notifyOnPublish: boolean;
    reminderNotificationsEnabled?: boolean;
    webUrl: string;
    submitShortcut?: 'enter' | 'mod+enter';
    autoHideAfterPublish?: boolean;
  };
  reminders?: {
    seenIds?: string[];
  };
  hotkey: { newBBTalk: string; toggleCompose?: string };
  compose: {
    pinned?: boolean;
    uploads?: Record<string, UploadItem[]>;
    draft: string;
    visibility: 'public' | 'private';
    lastSize: { width: number; height: number } | null;
    outbox: unknown[];
    drafts?: Record<string, string>;
    submissions?: Record<string, SubmissionIntent>;
    submissionsVersion?: number;
  };
  ai: { provider: string; openaiApiKey: string; customEndpoint: string };
}

const DEFAULTS: SettingsSchema = {
  auth: { apiUrl: 'https://bbtalk.space', email: '', displayName: '' },
  general: {
    autoStart: false,
    theme: 'system',
    notifyOnPublish: false,
    reminderNotificationsEnabled: true,
    webUrl: 'https://bbtalk.space',
  },
  hotkey: {
    toggleCompose: 'Alt+B',
    newBBTalk: 'CommandOrControl+Shift+N',
  },
  compose: { draft: '', visibility: 'private', lastSize: null, outbox: [] },
  ai: { provider: 'noop', openaiApiKey: '', customEndpoint: '' },
};

// electron-store 默认路径 = app.getPath('userData')/config.json
export const store = new Store<SettingsSchema>({
  name: 'chewybbtalk',
  defaults: DEFAULTS,
});

const savedCompose = store.get('compose');
const migratedCompose = migrateComposeV1(savedCompose);
if (migratedCompose !== savedCompose) store.set('compose', migratedCompose);
