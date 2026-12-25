import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

const buildId = Date.now().toString(36)

export default defineConfig(({ mode }) => ({
  define: { __BUILD_ID__: JSON.stringify(mode === 'test' ? 'test' : buildId) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'hono/jsx' } },
  plugins: mode === 'test' ? [] : [cloudflare()],
  environments: {
    client: {
      build: {
        rolldownOptions: {
          input: { home: 'src/client/home.tsx', main: 'src/styles/main.css' },
          output: {
            // Later chunks import this exact address. Any other one, even with a query, starts a second copy of the app.
            entryFileNames: 'assets/[name].js',
            chunkFileNames: 'assets/[name]-[hash].js',
            assetFileNames: 'assets/[name][extname]',
          },
        },
      },
    },
  },
}))
