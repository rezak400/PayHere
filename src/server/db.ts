import type { Handle } from '../shared/handle.ts'
import { DEFAULT_LOCALE, isLocale } from '../shared/locales.ts'
import { parseMethod, type Page, type PageInput } from '../shared/page.ts'

export type KeyHash = string & { readonly __brand: 'KeyHash' }

type PageRow = { handle: Handle; name: string; locale: string; methods: string; updated_at: number; card_at: number | null }

// A method that no longer passes the current rules is hidden. The rest of the page keeps working.
function toPage(row: PageRow): Page {
  const stored: unknown = JSON.parse(row.methods)
  const methods = (Array.isArray(stored) ? stored : []).flatMap((item) => {
    const parsed = parseMethod(item)
    return parsed.ok ? [parsed.value] : []
  })
  return {
    handle: row.handle,
    name: row.name,
    locale: isLocale(row.locale) ? row.locale : DEFAULT_LOCALE,
    methods,
    updatedAt: row.updated_at,
    cardVersion: Math.max(row.updated_at, row.card_at ?? 0),
  }
}

export async function findPage(db: D1Database, handle: Handle): Promise<Page | undefined> {
  const row = await db
    .prepare(
      `SELECT p.handle, p.name, p.locale, p.methods, p.updated_at, c.updated_at AS card_at
       FROM pages p LEFT JOIN cards c ON c.handle = p.handle WHERE p.handle = ?`,
    )
    .bind(handle)
    .first<PageRow>()
  return row ? toPage(row) : undefined
}

export async function findKeyHash(db: D1Database, handle: Handle): Promise<KeyHash | null> {
  return db.prepare('SELECT key_hash FROM pages WHERE handle = ?').bind(handle).first<KeyHash>('key_hash')
}

export async function takenHandles(db: D1Database, handles: readonly Handle[]): Promise<Set<string>> {
  const { results } = await db
    .prepare(`SELECT handle FROM pages WHERE handle IN (${handles.map(() => '?').join()})`)
    .bind(...handles)
    .all<{ handle: string }>()
  return new Set(results.map((row) => row.handle))
}

/** Returns false when somebody already holds the handle. */
export async function insertPage(db: D1Database, page: PageInput, keyHash: KeyHash, now: number): Promise<boolean> {
  const { meta } = await db
    .prepare(
      `INSERT INTO pages (handle, name, locale, methods, key_hash, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT DO NOTHING`,
    )
    .bind(page.handle, page.name, page.locale, JSON.stringify(page.methods), keyHash, now)
    .run()
  return meta.changes > 0
}

/** Also drops the preview card, so a link never previews the old name. The browser uploads a new one next. */
export async function updatePage(db: D1Database, page: PageInput, now: number): Promise<void> {
  await db.batch([
    db
      .prepare('UPDATE pages SET name = ?, locale = ?, methods = ?, updated_at = ? WHERE handle = ?')
      .bind(page.name, page.locale, JSON.stringify(page.methods), now, page.handle),
    db.prepare('DELETE FROM cards WHERE handle = ?').bind(page.handle),
  ])
}

export async function deletePage(db: D1Database, handle: Handle): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM cards WHERE handle = ?').bind(handle),
    db.prepare('DELETE FROM reports WHERE handle = ?').bind(handle),
    db.prepare('DELETE FROM pages WHERE handle = ?').bind(handle),
  ])
}

export async function saveCard(db: D1Database, handle: Handle, png: Uint8Array, now: number): Promise<void> {
  await db
    .prepare('INSERT INTO cards (handle, png, updated_at) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET png = excluded.png, updated_at = excluded.updated_at')
    .bind(handle, png, now)
    .run()
}

export async function findCard(db: D1Database, handle: Handle): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const png = await db.prepare('SELECT png FROM cards WHERE handle = ?').bind(handle).first<number[]>('png')
  return png ? new Uint8Array(png) : undefined
}

export async function insertReport(db: D1Database, report: { handle: Handle; reason: string; details: string; now: number }): Promise<void> {
  await db
    .prepare('INSERT INTO reports (handle, reason, details, created_at) VALUES (?, ?, ?, ?)')
    .bind(report.handle, report.reason, report.details, report.now)
    .run()
}
