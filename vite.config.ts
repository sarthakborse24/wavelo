import { defineConfig, loadEnv, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'
import { brand } from './src/config'
import { handler } from './netlify/lib/catalog'

function serveCatalog(middlewares: Connect.Server) {
  middlewares.use('/api/catalog', async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost')
    const result = await handler({
      httpMethod: req.method || 'GET',
      queryStringParameters: Object.fromEntries(url.searchParams),
      headers: {},
    })
    res.writeHead(result.statusCode, result.headers)
    res.end(result.body)
  })
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const name = env.VITE_APP_NAME || brand.name
  for (const key of [
    'JAMENDO_CLIENT_ID',
    'AUDIUS_API_KEY',
    'MUSICBRAINZ_CONTACT',
    'SUPABASE_URL',
    'VITE_SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
  ]) {
    if (env[key] && !process.env[key]) process.env[key] = env[key]
  }
  const appShellFiles = new Set(['index.html'])

  return {
    plugins: [
      react(),
      {
        name: 'catalog-local',
        configureServer: (server) => serveCatalog(server.middlewares),
        configurePreviewServer: (server) => serveCatalog(server.middlewares),
      },
      { name: 'app-brand', transformIndexHtml: (html) => html.replaceAll('%WAVELO_NAME%', name) },
      {
        name: 'pwa-app-shell',
        apply: 'build',
        enforce: 'post',
        generateBundle(_, bundle) {
          appShellFiles.clear()
          appShellFiles.add('index.html')

          // Follow static imports so lazy routes stay out of the install download.
          function includeChunk(fileName: string) {
            const chunk = bundle[fileName]
            if (chunk?.type !== 'chunk' || appShellFiles.has(fileName)) return
            appShellFiles.add(fileName)
            chunk.viteMetadata?.importedCss.forEach((file) => appShellFiles.add(file))
            chunk.imports.forEach(includeChunk)
          }

          for (const output of Object.values(bundle)) {
            if (output.type === 'chunk' && output.isEntry) includeChunk(output.fileName)
          }
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeManifestIcons: false,
        manifestFilename: 'manifest.webmanifest',
        manifest: {
          name,
          short_name: name,
          description: 'Find your frequency. Discover independent music.',
          theme_color: '#0A0A0F',
          background_color: '#0A0A0F',
          display: 'standalone',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          ],
        },
        workbox: {
          globPatterns: ['index.html', 'assets/**/*.{js,css}'],
          manifestTransforms: [
            async (entries) => ({
              manifest: entries.filter(({ url }) => appShellFiles.has(url)),
              warnings: [],
            }),
          ],
          navigateFallbackDenylist: [/^\/api\//, /^\/\.netlify\//],
          runtimeCaching: [
            {
              urlPattern: ({ request, sameOrigin, url }) =>
                sameOrigin &&
                !url.search &&
                (['script', 'style', 'font'].includes(request.destination)
                  ? /^\/assets\/[^/]+\.(js|css|woff2)$/.test(url.pathname)
                  : request.destination === 'image' && /^\/art\/[^/]+\.jpg$/.test(url.pathname)),
              handler: 'CacheFirst',
              options: {
                cacheName: 'wavelo-assets',
                expiration: { maxEntries: 100, maxAgeSeconds: 7 * 24 * 60 * 60 },
              },
            },
          ],
        },
      }),
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  }
})
