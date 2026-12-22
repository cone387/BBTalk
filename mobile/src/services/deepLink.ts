/**
 * Deep Link parser for BBTalk native URL scheme (`bbtalk://`).
 *
 * Supported routes:
 *   - bbtalk://compose              -> open Compose screen
 *   - bbtalk://compose?mode=voice   -> open Compose screen and start voice recording
 *   - bbtalk://record/<uid>         -> open RecordDetail screen for `<uid>`
 *   - bbtalk://share                -> consume pending Share Extension payload and open Compose
 */

export type BBTalkDeepLink =
  | { type: 'compose'; mode: 'text' | 'voice' }
  | { type: 'record'; uid: string }
  | { type: 'share' };

export interface LockedComposeIntent {
  nonce: number;
  autoStartVoice?: boolean;
  focusInput?: boolean;
  sharedPayload?: import('./shareExtension').SharedPayload;
}

let pendingLockedComposeIntent: LockedComposeIntent | null = null;
const lockedComposeListeners = new Set<() => void>();

export function emitLockedComposeIntent(intent: Omit<LockedComposeIntent, 'nonce'> & { nonce?: number }): void {
  pendingLockedComposeIntent = { ...intent, nonce: intent.nonce ?? Date.now() };
  lockedComposeListeners.forEach((listener) => listener());
}

export function consumeLockedComposeIntent(): LockedComposeIntent | null {
  const current = pendingLockedComposeIntent;
  pendingLockedComposeIntent = null;
  return current;
}

export function subscribeLockedComposeIntent(listener: () => void): () => void {
  lockedComposeListeners.add(listener);
  return () => {
    lockedComposeListeners.delete(listener);
  };
}

export function parseBBTalkUrl(rawUrl: string | null | undefined): BBTalkDeepLink | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!/^bbtalk:\/\//i.test(trimmed)) return null;

  const withoutScheme = trimmed.slice('bbtalk://'.length);
  const [pathPart, queryPart = ''] = withoutScheme.split('?', 2);
  const segments = pathPart.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const host = segments[0].toLowerCase();

  if (host === 'compose') {
    const params = new URLSearchParams(queryPart);
    const mode = params.get('mode')?.toLowerCase() === 'voice' ? 'voice' : 'text';
    return { type: 'compose', mode };
  }

  if (host === 'share') {
    return { type: 'share' };
  }

  if (host === 'record') {
    const rawUid = segments[1] ?? new URLSearchParams(queryPart).get('uid') ?? '';
    let uid = '';
    try {
      uid = decodeURIComponent(rawUid).trim();
    } catch {
      uid = rawUid.trim();
    }
    if (!uid) return null;
    return { type: 'record', uid };
  }

  return null;
}
