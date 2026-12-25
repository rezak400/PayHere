import { isEditKey } from '../shared/edit-key.ts'
import type { KeyHash } from './db.ts'

export async function hashFromHeader(authorization: string | undefined): Promise<KeyHash | undefined> {
  const key = authorization?.replace(/^Bearer /, '')
  if (!isEditKey(key)) return undefined
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('') as KeyHash
}

export function sameHash(a: KeyHash, b: KeyHash): boolean {
  const [left, right] = [a, b].map((hash) => new TextEncoder().encode(hash))
  return !!left && !!right && left.byteLength === right.byteLength && crypto.subtle.timingSafeEqual(left, right)
}
