import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { parseHandle, suggestHandles, type Handle } from '../shared/handle.ts'
import { parsePageInput } from '../shared/page.ts'
import { CARD_MAX_BYTES, isCardPng } from '../shared/png.ts'
import { isRecord } from '../shared/result.ts'
import { hashFromHeader, sameHash } from './auth.ts'
import { deletePage, findKeyHash, insertPage, saveCard, takenHandles, updatePage } from './db.ts'
import { rateLimit, type App } from './http.ts'

const MAX_JSON = 32 * 1024

const tooLarge = (c: Context) => c.json({ error: 'tooLarge' }, 413)

async function suggestion(db: D1Database, handle: Handle): Promise<Handle | undefined> {
  const options = suggestHandles(handle, Math.random())
  const taken = await takenHandles(db, options)
  return options.find((option) => !taken.has(option))
}

async function readJson(c: Context): Promise<Record<string, unknown>> {
  const body: unknown = await c.req.json().catch(() => undefined)
  return isRecord(body) ? body : {}
}

/** The handle, if the page exists and the Authorization header holds its edit key. */
async function authorize(c: Context<App>): Promise<Handle | undefined> {
  const handle = parseHandle(c.req.param('handle'))
  const hash = await hashFromHeader(c.req.header('Authorization'))
  if (!handle.ok || !hash) return undefined
  const stored = await findKeyHash(c.env.DB, handle.value)
  return stored && sameHash(stored, hash) ? handle.value : undefined
}

const denied = (c: Context) => c.json({ error: 'editWrong' }, 401)

export const api = new Hono<App>()
  .get('/handles/:handle', rateLimit('CHECK_LIMIT'), async (c) => {
    const handle = parseHandle(c.req.param('handle'))
    if (!handle.ok) return c.json({ status: 'invalid', error: handle.error })
    const taken = await takenHandles(c.env.DB, [handle.value])
    if (!taken.size) return c.json({ status: 'free' })
    return c.json({ status: 'taken', suggestion: await suggestion(c.env.DB, handle.value) })
  })

  .post('/pages', rateLimit('WRITE_LIMIT'), bodyLimit({ maxSize: MAX_JSON, onError: tooLarge }), async (c) => {
    const hash = await hashFromHeader(c.req.header('Authorization'))
    if (!hash) return denied(c)
    const page = parsePageInput(await readJson(c))
    if (!page.ok) return c.json({ error: 'invalid', issues: page.error }, 422)
    const { handle } = page.value
    const now = Date.now()
    if (await insertPage(c.env.DB, page.value, hash, now)) return c.json({ handle }, 201)
    // The browser picks the key, so a retry after a lost response arrives with the same one and must succeed.
    const stored = await findKeyHash(c.env.DB, handle)
    if (stored && sameHash(stored, hash)) {
      await updatePage(c.env.DB, page.value, now)
      return c.json({ handle })
    }
    return c.json({ error: 'handleTaken', suggestion: await suggestion(c.env.DB, handle) }, 409)
  })

  .get('/pages/:handle/key', rateLimit('CHECK_LIMIT'), async (c) => ((await authorize(c)) ? c.body(null, 204) : denied(c)))

  .put('/pages/:handle', rateLimit('WRITE_LIMIT'), bodyLimit({ maxSize: MAX_JSON, onError: tooLarge }), async (c) => {
    const handle = await authorize(c)
    if (!handle) return denied(c)
    const page = parsePageInput({ ...(await readJson(c)), handle })
    if (!page.ok) return c.json({ error: 'invalid', issues: page.error }, 422)
    await updatePage(c.env.DB, page.value, Date.now())
    return c.json({ handle })
  })

  .delete('/pages/:handle', rateLimit('WRITE_LIMIT'), async (c) => {
    const handle = await authorize(c)
    if (!handle) return denied(c)
    await deletePage(c.env.DB, handle)
    return c.body(null, 204)
  })

  .put('/pages/:handle/card', rateLimit('WRITE_LIMIT'), bodyLimit({ maxSize: CARD_MAX_BYTES, onError: tooLarge }), async (c) => {
    const handle = await authorize(c)
    if (!handle) return denied(c)
    const png = new Uint8Array(await c.req.arrayBuffer())
    if (c.req.header('Content-Type') !== 'image/png' || !isCardPng(png)) return c.json({ error: 'cardInvalid' }, 415)
    await saveCard(c.env.DB, handle, png, Date.now())
    return c.body(null, 204)
  })

  .all('*', (c) => c.json({ error: 'notFound' }, 404))
