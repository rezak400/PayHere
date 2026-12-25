import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/server/index.tsx' with { type: 'cf-worker' }

// No database, no storage and no rate limits: the server only hands out the app.
export default defineConfig(() => ({
  worker: {
    name: 'pay-zatech-id',
    entrypoint,
    compatibilityDate: '2026-12-08',
    domains: ['pay.zatech.id'],
    workersDev: false,
    env: {
      ASSETS: bindings.assets(),
    },
  },
}))
