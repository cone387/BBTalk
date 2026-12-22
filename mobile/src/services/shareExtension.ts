/**
 * iOS Share Extension JS Bridge & Payload Formatter
 *
 * 原生模块 `BBTalkShareBridge` 位于 `mobile/plugins/ios-extensions/BBTalkShareBridge.swift`，
 * 在 Expo Go / Web / Jest 环境中安全降级为 no-op。
 */
import { NativeModules, Platform } from 'react-native';

export interface SharedFileItem {
  uri: string;
  name: string;
  mime: string;
  size?: number;
  width?: number;
  height?: number;
}

export interface SharedPayload {
  id: string;
  text?: string;
  url?: string;
  title?: string;
  files: SharedFileItem[];
  createdAt?: string;
}

export interface FormattedSharedDraft {
  content: string;
  /** 当分享的是网页链接时，把光标放在开头方便用户直接补充想法 */
  cursorAtStart: boolean;
  files: SharedFileItem[];
}

interface NativeShareBridge {
  consumePendingShare(): Promise<string | null>;
}

const NATIVE_MODULE_NAME = 'BBTalkShareBridge';

function getNativeShareBridge(): NativeShareBridge | null {
  const mod = (NativeModules as Record<string, unknown>)[NATIVE_MODULE_NAME];
  if (!mod || typeof (mod as NativeShareBridge).consumePendingShare !== 'function') {
    return null;
  }
  return mod as NativeShareBridge;
}

export function isShareBridgeSupported(): boolean {
  if (Platform.OS !== 'ios') return false;
  return getNativeShareBridge() !== null;
}

/** 解析并归一化原生写入的共享载荷，非法字段安全过滤 */
export function normalizeSharedPayload(input: unknown): SharedPayload | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const text = typeof raw.text === 'string' && raw.text.trim() ? raw.text.trim() : undefined;
  const url = typeof raw.url === 'string' && raw.url.trim() ? raw.url.trim() : undefined;
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : undefined;
  const rawFiles = Array.isArray(raw.files) ? raw.files : [];
  const files: SharedFileItem[] = [];
  for (const item of rawFiles) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    if (typeof f.uri !== 'string' || !f.uri.trim()) continue;
    const name = typeof f.name === 'string' && f.name.trim() ? f.name.trim() : 'shared-file';
    const mime = typeof f.mime === 'string' && f.mime.trim() ? f.mime.trim() : 'application/octet-stream';
    const file: SharedFileItem = { uri: f.uri.trim(), name, mime };
    if (typeof f.size === 'number' && Number.isFinite(f.size) && f.size >= 0) file.size = f.size;
    if (typeof f.width === 'number' && Number.isFinite(f.width) && f.width > 0) file.width = f.width;
    if (typeof f.height === 'number' && Number.isFinite(f.height) && f.height > 0) file.height = f.height;
    files.push(file);
  }
  if (!text && !url && files.length === 0) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `share_${Date.now()}`;
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : undefined;
  return { id, text, url, title, files, createdAt };
}

/** 从 App Group 读取并消费最近一次来自 iOS 分享扩展的待导入内容 */
export async function consumePendingShare(): Promise<SharedPayload | null> {
  const mod = getNativeShareBridge();
  if (!mod) return null;
  try {
    const raw = await mod.consumePendingShare();
    if (!raw) return null;
    return normalizeSharedPayload(JSON.parse(raw));
  } catch (error) {
    console.warn('[ShareExtension] consumePendingShare failed:', error);
    return null;
  }
}

/** 将分享载荷格式化为编辑器初始内容和光标位置 */
export function formatSharedPayload(payload: SharedPayload): FormattedSharedDraft {
  const parts: string[] = [];
  let cursorAtStart = false;

  const cleanTitle = payload.title?.replace(/[\[\]]/g, '').trim();
  const cleanUrl = payload.url?.trim();
  const cleanText = payload.text?.trim();

  if (cleanText && cleanText !== cleanUrl && cleanText !== cleanTitle) {
    parts.push(cleanText);
  }

  if (cleanUrl) {
    const linkMarkdown = cleanTitle ? `[${cleanTitle}](${cleanUrl})` : cleanUrl;
    parts.push(linkMarkdown);
    if (!cleanText || cleanText === cleanUrl || cleanText === cleanTitle) {
      cursorAtStart = true;
    }
  }

  let content = parts.join('\n\n');
  if (cursorAtStart && content) {
    content = `\n\n${content}`;
  }

  return {
    content,
    cursorAtStart,
    files: payload.files,
  };
}
