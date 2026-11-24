import { expect, test, type Page } from '@playwright/test'
const user = {
  id: 'e45af629-5bb1-4b54-9175-11633ba0c901',
  email: 'listener@example.com',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-10-01T00:00:00Z',
}
const now = Math.floor(Date.now() / 1000)
const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: user.id, exp: now + 3600, iat: now }, 'sample']
  .map((v) => (typeof v === 'string' ? v : Buffer.from(JSON.stringify(v)).toString('base64url')))
  .join('.')
const item = {
  id: 'smoke-track',
  title: 'Midnight Test',
  duration: 16,
  is_streamable: true,
  genre: 'Electronic',
  user: { id: 'smoke-user', name: 'Test Artist', handle: 'test-artist' },
}
const art = { sm: '/art/night-drive.jpg', md: '/art/night-drive.jpg', lg: '/art/night-drive.jpg' }
const fixture = {
  id: 'audius:smoke-track',
  provider: 'audius',
  title: item.title,
  artists: [{ id: 'audius:smoke-user', name: item.user.name }],
  durationMs: 16000,
  artworkUrl: art,
  streamUrl: 'https://api.audius.co/v1/tracks/smoke-track/stream',
  playbackType: 'full',
  sourceUrl: 'https://audius.co/test-artist/midnight-test',
}
async function mockCatalog(page: Page) {
  await page.route('**/api/catalog?**', async (route) => {
    const url = new URL(route.request().url())
    const action = url.searchParams.get('action')
    const provider = url.searchParams.get('provider')
    if (provider !== 'audius') return route.fulfill({ status: 503, json: { error: 'unconfigured' } })
    await route.fulfill({
      json: {
        data:
          action === 'search'
            ? [{ ...item, artwork: { '150x150': art.sm, '480x480': art.md, '1000x1000': art.lg } }]
            : [],
      },
    })
  })
}
function tone() {
  const samples = 8000 * 16
  const data = Buffer.alloc(44 + samples * 2)
  data.write('RIFF', 0)
  data.writeUInt32LE(data.length - 8, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(8000, 24)
  data.writeUInt32LE(16000, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++)
    data.writeInt16LE(Math.floor(400 * Math.sin((i * 2 * Math.PI * 220) / 8000)), 44 + i * 2)
  return data
}

test('searches, plays and saves a track', async ({ page }) => {
  await mockCatalog(page)
  let liked = false
  await page.route('**/test-supabase/auth/v1/**', async (route) => {
    const session = {
      access_token: token,
      refresh_token: 'smoke-refresh',
      expires_in: 3600,
      expires_at: now + 3600,
      token_type: 'bearer',
      user,
    }
    await route.fulfill({ json: route.request().url().includes('/user') ? user : session })
  })
  await page.route('**/test-supabase/rest/v1/**', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)
    if (route.request().method() === 'POST') {
      if (name === 'liked_tracks') liked = true
      return route.fulfill({ status: 201, body: '' })
    }
    return route.fulfill({
      json:
        name === 'profiles'
          ? [{ id: user.id, display_name: 'Test Listener' }]
          : name === 'liked_tracks' && liked
            ? [{ tracks_cache: { payload: fixture } }]
            : [],
    })
  })
  await page.route('https://api.audius.co/v1/tracks/smoke-track/stream**', (route) =>
    route.fulfill({
      contentType: 'audio/wav',
      body: tone(),
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  )
  await page.goto('/login')
  await page.getByRole('textbox', { name: 'Email address' }).fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill('test-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('searchbox', { name: 'Search tracks, artists, albums…' }).fill('Midnight Test')
  await expect(page.getByRole('heading', { name: 'Midnight Test' })).toBeVisible()
  await page.getByRole('button', { name: 'Play Midnight Test', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause playback' })).toBeVisible()
  await expect
    .poll(() => page.locator('audio').evaluate((el) => (el as HTMLAudioElement).currentTime))
    .toBeGreaterThan(0.2)
  const saved = page.waitForRequest((r) => r.url().includes('/liked_tracks') && r.method() === 'POST')
  await page.getByRole('button', { name: 'Like Midnight Test', exact: true }).click()
  await saved
  await expect(page.getByRole('button', { name: 'Unlike Midnight Test', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

for (const width of [360, 768, 1024, 1440, 1920]) {
  test('fits the home layout at ' + width + 'px', async ({ page }, info) => {
    await mockCatalog(page)
    await page.setViewportSize({ width, height: width < 768 ? 800 : 1000 })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Find your frequency.' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Trending right now' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Play audio' })).toBeVisible()
    const widths = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
    }))
    expect(widths.document).toBeLessThanOrEqual(widths.viewport)
    if (width < 768) {
      await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible()
      await page.getByRole('button', { name: 'Open Now Playing' }).click()
      await expect(page.getByRole('dialog', { name: 'Now Playing' })).toBeVisible()
      await page.getByRole('button', { name: 'Close now playing' }).click()
    }
    await page.screenshot({ path: info.outputPath('home-' + width + '.png'), animations: 'disabled' })
  })
}
