import type { EditKey } from '../shared/edit-key.ts'
import { isRecord } from '../shared/result.ts'
import type { PageInput } from '../shared/page.ts'

export type ApiFailure = { ok: false; status: number; body: Record<string, unknown> }
export type ApiResult = { ok: true; body: Record<string, unknown> } | ApiFailure

/** Status 0 means the request never reached the server. */
async function call(path: string, init: RequestInit & { key?: EditKey } = {}): Promise<ApiResult> {
  const { key, ...rest } = init
  const headers = new Headers(init.headers)
  if (key) headers.set('Authorization', `Bearer ${key}`)
  try {
    const response = await fetch(`/api${path}`, { ...rest, headers })
    const parsed: unknown = response.status === 204 ? {} : await response.json().catch(() => ({}))
    const body = isRecord(parsed) ? parsed : {}
    return response.ok ? { ok: true, body } : { ok: false, status: response.status, body }
  } catch (error) {
    if (init.signal?.aborted) throw error
    return { ok: false, status: 0, body: {} }
  }
}

const json = (body: object) => ({ body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })

export const checkHandle = (handle: string, signal: AbortSignal) => call(`/handles/${handle}`, { signal })
export const createPage = (page: PageInput, key: EditKey) => call('/pages', { method: 'POST', key, ...json(page) })
export const updatePage = (page: PageInput, key: EditKey) => call(`/pages/${page.handle}`, { method: 'PUT', key, ...json(page) })
export const deletePage = (handle: string, key: EditKey) => call(`/pages/${handle}`, { method: 'DELETE', key })
export const verifyKey = (handle: string, key: EditKey) => call(`/pages/${handle}/key`, { key })
export const uploadCard = (handle: string, key: EditKey, png: Blob) =>
  call(`/pages/${handle}/card`, { method: 'PUT', key, body: png, headers: { 'Content-Type': 'image/png' }, signal: AbortSignal.timeout(8000) })
    .catch(() => undefined)
