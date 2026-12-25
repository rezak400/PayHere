import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/server/index.tsx' with { type: 'cf-worker' }

// Local tools address a D1 database by id. Deploys leave the id out, so Cloudflare creates the real one.
const LOCAL_D1 = '00000000-0000-4000-8000-000000000001'

export default defineConfig(({ mode }) => ({
  worker: {
    name: 'pay-zatech-id',
    entrypoint,
    compatibilityDate: '2026-12-08',
    domains: ['pay.zatech.id'],
    workersDev: false,
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1(mode === 'development' ? { id: LOCAL_D1 } : { name: 'pay-zatech-id' }),
      WRITE_LIMIT: bindings.rateLimit({ namespace: '92201', simple: { limit: 20, period: 60 } }),
      CHECK_LIMIT: bindings.rateLimit({ namespace: '92202', simple: { limit: 60, period: 60 } }),
    },
  },
}))
