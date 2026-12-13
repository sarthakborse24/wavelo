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
const storageKey = 'sb-127-auth-token'
function sessionFixture() {
  const now = Math.floor(Date.now() / 1000)
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: user.id, exp: now + 3600 }, 'sample']
    .map((value) =>
      typeof value === 'string' ? value : Buffer.from(JSON.stringify(value)).toString('base64url'),
    )
    .join('.')
  return {
    access_token: token,
    refresh_token: 'test-refresh',
    expires_at: now + 3600,
    expires_in: 3600,
    token_type: 'bearer',
    user,
  }
}

const rows = Array.from({ length: 41 }, (_, index) => ({
  id: `00000000-0000-4000-a000-${String(100 - index).padStart(12, '0')}`,
  played_at: '2026-10-05T12:00:00+00:00',
  duration_played_ms: 30000,
  tracks_cache: {
    payload: {
      id: 'audius:history-' + index,
      provider: 'audius',
      title: 'History Track ' + index,
      artists: [{ id: 'audius:fixture-artist', name: 'Fixture Artist' }],
      durationMs: 60000,
      artworkUrl: { sm: '', md: '', lg: '' },
      playbackType: 'none',
      sourceUrl: 'https://audius.co/',
    },
  },
}))

async function mockAccount(page: Page) {
  const reads: { table: string; params: URLSearchParams }[] = []
  await page.route('https://**/*', (route) => route.abort())
  await page.route('**/api/catalog?**', (route) =>
    route.fulfill({ json: { data: [], results: [], recordings: [] } }),
  )
  await page.route('**/test-supabase/auth/v1/user', (route) => route.fulfill({ json: user }))
  await page.route('**/test-supabase/rest/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const table = url.pathname.split('/').at(-1)!
    if (route.request().method() !== 'GET') return route.fulfill({ status: 201, body: '' })
    reads.push({ table, params: url.searchParams })
    const json =
      table === 'profiles'
        ? [{ id: user.id, display_name: 'Fixture Listener' }]
        : table === 'listening_history'
          ? url.searchParams.has('or')
            ? rows.slice(40)
            : rows.slice(0, Number(url.searchParams.get('limit')))
          : []
    await route.fulfill({ json })
  })
  return reads
}

test('guests defer Supabase and pick up a session from another tab', async ({ page, context }) => {
  const reads = await mockAccount(page)
  const sdkRequests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('@supabase_supabase-js')) sdkRequests.push(request.url())
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Find your frequency.' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(sdkRequests).toEqual([])
  expect(reads).toEqual([])

  const otherTab = await context.newPage()
  await otherTab.goto('/robots.txt')
  await otherTab.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: storageKey,
    value: sessionFixture(),
  })
  await expect(page.getByRole('heading', { name: /, Fixture$/ })).toBeVisible()
  expect(sdkRequests).toHaveLength(1)
  await otherTab.close()
})

test('loads library sections on demand and pages older listening history', async ({ page }) => {
  const reads = await mockAccount(page)
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: storageKey,
    value: sessionFixture(),
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /, Fixture$/ })).toBeVisible()
  await expect
    .poll(() => reads.find((read) => read.table === 'listening_history')?.params.get('limit'))
    .toBe('12')
  await page.waitForLoadState('networkidle')
  expect(
    reads
      .map((read) => read.table)
      .filter((table) => table !== 'user_settings')
      .sort(),
  ).toEqual(['liked_tracks', 'listening_history', 'playlists', 'profiles'])

  reads.length = 0
  await page.getByRole('button', { name: 'Like track', exact: true }).click()
  await expect.poll(() => reads.map((read) => read.table)).toEqual(['liked_tracks'])

  reads.length = 0
  await page.getByRole('link', { name: 'Your Library' }).first().click()
  await expect(page.getByRole('heading', { name: 'Your Library' })).toBeVisible()
  await page.getByRole('button', { name: 'Artists', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'No artists yet' })).toBeVisible()
  expect(reads.map((read) => read.table)).toEqual(['followed_artists'])
  await page.getByRole('button', { name: 'Albums', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'No albums yet' })).toBeVisible()
  expect(reads.map((read) => read.table)).toEqual(['followed_artists', 'saved_albums'])

  reads.length = 0
  await page.locator('.sidebar a[href="/history"]').click()
  const loadMore = page.getByRole('button', { name: 'Load more' })
  await expect(loadMore).toBeVisible()
  expect(reads.map((read) => [read.table, read.params.get('limit')])).toEqual([
    ['listening_history', '41'],
  ])
  await loadMore.click()
  await expect(loadMore).toHaveCount(0)
  expect(reads).toHaveLength(2)
  expect(reads[1].params.get('or')).toBe(
    `(played_at.lt.${rows[39].played_at},and(played_at.eq.${rows[39].played_at},id.lt.${rows[39].id}))`,
  )
  await expect(page.getByRole('heading', { name: 'Listening History' })).toBeVisible()
})

test('a password recovery callback still opens the password change form', async ({ page }) => {
  await mockAccount(page)
  const { access_token, refresh_token, expires_in, token_type } = sessionFixture()
  const fragment = new URLSearchParams({
    access_token,
    refresh_token,
    expires_in: String(expires_in),
    token_type,
    type: 'recovery',
  })
  await page.goto('/#' + fragment.toString())
  await expect(page).toHaveURL(/\/reset-password$/)
  await expect(page.getByRole('button', { name: 'Save password' })).toBeVisible()
})
