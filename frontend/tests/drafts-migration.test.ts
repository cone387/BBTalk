import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  DRAFT_DB_NAME,
  LEGACY_DRAFT_DB_NAME,
  openDraftDatabase,
  readDraft,
  resetDraftMigrationForTests,
} from '../src/services/drafts'

async function deleteIfExists(name: string) {
  await new Promise<void>(resolve => {
    const req = indexedDB.deleteDatabase(name)
    req.onsuccess = () => resolve()
    req.onerror = () => resolve()
    req.onblocked = () => resolve()
  })
}

beforeEach(async () => {
  resetDraftMigrationForTests()
  await deleteIfExists(DRAFT_DB_NAME)
  await deleteIfExists(LEGACY_DRAFT_DB_NAME)
})

describe('draft database migration', () => {
  it('migrates legacy drafts and submission intents to BBTalkDrafts and deletes the old DB', async () => {
    const legacy = await openDB(LEGACY_DRAFT_DB_NAME, 2, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) db.createObjectStore('drafts')
        if (oldVersion < 2) db.createObjectStore('intents')
      },
    })
    await legacy.put('drafts', {
      revision: 'rev-1',
      updatedAt: 1000,
      data: { content: '遗留草稿', tags: ['tag1'], visibility: 'private', attachments: [], uploads: [], location: null },
    }, 'scope-1')
    await legacy.put('intents', {
      key: 'intent-1',
      payload: { content: '遗留草稿', tags: ['tag1'], attachments: [], visibility: 'private' },
      state: 'pending',
    }, 'scope-1')
    legacy.close()

    const migratedDraft = await readDraft('scope-1')
    expect(migratedDraft?.data?.content).toBe('遗留草稿')

    const db = await openDraftDatabase()
    try {
      const migratedIntent = await db.get('intents', 'scope-1')
      expect(migratedIntent?.key).toBe('intent-1')
    } finally {
      db.close()
    }

    const names = (await indexedDB.databases()).map(d => d.name)
    expect(names).toContain(DRAFT_DB_NAME)
    expect(names).not.toContain(LEGACY_DRAFT_DB_NAME)
  })
})
