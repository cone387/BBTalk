import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from './session';

export interface PrivacyVisibleTag {
  id: string;
  name: string;
}

function storageKey(session: Session): string {
  return `bbtalk_privacy_visible_tags:${session.scope ?? 'signed-out'}`;
}

export async function loadPrivacyVisibleTags(session: Session): Promise<PrivacyVisibleTag[]> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(session));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PrivacyVisibleTag =>
        Boolean(item) && typeof item.id === 'string' && typeof item.name === 'string' && item.name.trim().length > 0,
    );
  } catch {
    return [];
  }
}

export async function setTagPrivacyVisible(
  session: Session,
  tag: PrivacyVisibleTag,
  visible: boolean,
): Promise<PrivacyVisibleTag[]> {
  const current = await loadPrivacyVisibleTags(session);
  const filtered = current.filter(item => item.id !== tag.id);
  const next = visible ? [...filtered, { id: tag.id, name: tag.name.trim() }] : filtered;
  try {
    await AsyncStorage.setItem(storageKey(session), JSON.stringify(next));
  } catch {
    /* ignore local storage errors so tag API operations stay reliable */
  }
  return next;
}

export async function syncPrivacyVisibleTags(
  session: Session,
  tags: { id: string; name: string; privacyVisible?: boolean }[],
): Promise<PrivacyVisibleTag[]> {
  const hasServerField = tags.some(t => typeof t.privacyVisible === 'boolean');
  if (!hasServerField) {
    return syncPrivacyVisibleTagNames(session, tags);
  }
  const next: PrivacyVisibleTag[] = tags
    .filter(t => t.privacyVisible && t.name.trim().length > 0)
    .map(t => ({ id: t.id, name: t.name.trim() }));
  try {
    await AsyncStorage.setItem(storageKey(session), JSON.stringify(next));
  } catch {
    /* ignore local storage errors so tag API operations stay reliable */
  }
  return next;
}

export async function syncPrivacyVisibleTagNames(
  session: Session,
  tags: { id: string; name: string }[],
): Promise<PrivacyVisibleTag[]> {
  const current = await loadPrivacyVisibleTags(session);
  if (current.length === 0) return current;
  const byId = new Map(tags.map(t => [t.id, t.name]));
  const next: PrivacyVisibleTag[] = [];
  let changed = false;
  for (const item of current) {
    const latestName = byId.get(item.id);
    if (latestName === undefined) {
      changed = true;
      continue;
    }
    if (latestName !== item.name) changed = true;
    next.push({ id: item.id, name: latestName });
  }
  if (changed) {
    await AsyncStorage.setItem(storageKey(session), JSON.stringify(next));
  }
  return next;
}
