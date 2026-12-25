import type { Context, MiddlewareHandler } from 'hono'

export type App = { Bindings: Env }

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
}

export const securityHeaders: MiddlewareHandler<App> = async (c, next) => {
  await next()
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) c.header(name, value)
  if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'private, no-cache')
}

export const rateLimit =
  (binding: 'WRITE_LIMIT' | 'CHECK_LIMIT'): MiddlewareHandler<App> =>
  async (c, next) => {
    const { success } = await c.env[binding].limit({ key: c.req.header('CF-Connecting-IP') ?? 'local' })
    if (!success) return c.json({ error: 'rateLimited' }, 429, { 'Retry-After': '60' })
    return next()
  }

/** Preview images are embedded by chat apps and other sites, so they are the only cross-origin resources. */
export const image = (c: Context<App>, body: Uint8Array<ArrayBuffer> | string, type: string): Response =>
  c.body(body, 200, {
    'Content-Type': type,
    'Cache-Control': 'public, max-age=3600',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  })
