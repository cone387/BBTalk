import type { Attachment } from '../types';

/** Scoped local cache path for video fallback downloads. */
export function videoCachePath(attachment: Attachment, scope: string | null): string {
  const FileSystem = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy');
  const identity = JSON.stringify([scope, attachment.uid, attachment.url]);
  let first = 0x811c9dc5;
  let second = 0x1505;
  for (let index = 0; index < identity.length; index++) {
    const value = identity.charCodeAt(index);
    first = Math.imul(first ^ value, 0x01000193);
    second = Math.imul(second, 33) ^ value;
  }
  const key = [first, second].map(value => (value >>> 0).toString(16).padStart(8, '0')).join('');
  const ext = /\.([a-z0-9]{1,8})$/i.exec(attachment.originalFilename || attachment.filename || '')?.[1] || 'mp4';
  return `${FileSystem.cacheDirectory}video_v1_${key}.${ext}`;
}

let sequence = 0;
export function videoStagingPath(destination: string): string {
  return `${destination}.${Date.now()}_${++sequence}.part`;
}
