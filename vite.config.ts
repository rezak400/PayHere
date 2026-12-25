import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

const buildId = Date.now().toString(36)

export default defineConfig(({ mode }) => ({
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'hono/jsx' } },
  plugins: mode === 'test' ? [] : [cloudflare()],
  environments: {
    client: {
      build: {
        rolldownOptions: {
          input: { builder: 'src/client/builder.tsx', pay: 'src/client/pay.tsx', main: 'src/styles/main.css' },
          output: {
            entryFileNames: 'assets/[name].js',
            chunkFileNames: 'assets/[name]-[hash].js',
            assetFileNames: 'assets/[name][extname]',
          },
        },
      },
    },
  },
}))
