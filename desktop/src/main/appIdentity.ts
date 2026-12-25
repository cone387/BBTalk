import { app } from 'electron';
import { cpSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

export const USER_DATA_DIR_NAME = 'bbtalk-desktop';
export const LEGACY_USER_DATA_DIR_NAME = 'chewybbtalk-desktop';

// Migrate legacy packaged userData directory once so existing accounts and drafts stay intact.
// Development and integration entry points retain their isolated profiles.
if (app.isPackaged) {
  const appData = app.getPath('appData');
  const legacyUserData = join(appData, LEGACY_USER_DATA_DIR_NAME);
  const userData = join(appData, USER_DATA_DIR_NAME);

  if (existsSync(legacyUserData) && !existsSync(userData)) {
    try {
      renameSync(legacyUserData, userData);
    } catch {
      try {
        cpSync(legacyUserData, userData, { recursive: true });
      } catch {
        // Fallback to creating a fresh directory below if migration cannot complete.
      }
    }
  }

  mkdirSync(userData, { recursive: true });
  app.setPath('userData', userData);
  app.setName('BBTalk');
}
