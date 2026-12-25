export type EditKey = string & { readonly __brand: 'EditKey' }

/** 32 random bytes as base64url. */
export const isEditKey = (value: unknown): value is EditKey => typeof value === 'string' && /^[\w-]{43}$/.test(value)

export function newEditKey(): EditKey {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') as EditKey
}

export const editUrl = (origin: string, handle: string, key: EditKey): string => `${origin}/${handle}/edit#k=${key}`

export function keyFromLink(text: string): EditKey | undefined {
  const key = /(?:#k=|^)([\w-]{43})$/.exec(text.trim())?.[1]
  return isEditKey(key) ? key : undefined
}
