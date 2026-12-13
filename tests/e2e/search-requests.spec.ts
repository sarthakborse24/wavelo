import { expect, test, type Page } from '@playwright/test'

const artist = { id: 'needle-artist', name: 'Needle Artist', handle: 'needle-artist' }
const track = { id: 'needle-track', title: 'Needle Song', duration: 60, user: artist }
const album = {
  id: 'needle-album',
  playlist_name: 'Needle Album',
  is_album: true,
  user: artist,
  tracks: [track],
}
const playlist = { id: 'needle-playlist', playlist_name: 'Needle Playlist', user: artist }
const searchActions = ['audius/search', 'jamendo/search', 'itunes/search', 'musicbrainz/search']

async function recordCatalogRequests(page: Page) {
  const requests: { action: string; query: string | null }[] = []
  const audiusResponses = {
    search: [track],
    artists: [artist],
    playlists: [album, playlist],
    playlist: [album],
    artist: [artist],
  }
  page.on('requestfinished', (request) => {
    const url = new URL(request.url())
    if (url.pathname !== '/api/catalog') return
    const params = url.searchParams
    requests.push({
      action: params.get('provider') + '/' + params.get('action'),
      query: params.get('q'),
    })
  })
  await page.route('**/api/catalog?**', (route) => {
    const params = new URL(route.request().url()).searchParams
    const provider = params.get('provider')
    const action = params.get('action') as keyof typeof audiusResponses
    return route.fulfill({
      json: { data: provider === 'audius' ? audiusResponses[action] || [] : [] },
    })
  })
  return requests
}

test('loads only the selected search tab and reuses responses across tabs', async ({ page }) => {
  const requests = await recordCatalogRequests(page)
  const operations = (query = 'needle') =>
    requests
      .filter((request) => request.query === query)
      .map((request) => request.action)
      .sort()

  await page.goto('/search?q=needle&type=Songs')
  await expect(page.getByRole('link', { name: 'Needle Song', exact: true })).toBeVisible()
  await expect.poll(() => operations()).toEqual([...searchActions].sort())

  await page.getByRole('button', { name: 'Albums', exact: true }).click()
  await expect(page.getByRole('link', { name: 'View Needle Album' })).toBeVisible()
  await expect.poll(() => operations()).toEqual([...searchActions, 'audius/playlists'].sort())

  await page.getByRole('button', { name: 'Playlists', exact: true }).click()
  await expect(page.getByRole('link', { name: 'View Needle Playlist' })).toBeVisible()
  await page.getByRole('button', { name: 'Artists', exact: true }).click()
  await expect(page.getByRole('link', { name: 'View Needle Artist' })).toBeVisible()
  await expect
    .poll(() => operations())
    .toEqual([...searchActions, 'audius/artists', 'audius/playlists'].sort())

  await page.getByRole('button', { name: 'All', exact: true }).click()
  await expect(page.getByRole('link', { name: 'View Needle Album' })).toBeVisible()
  await page.getByRole('button', { name: 'Playlists', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Search tracks, artists, albums…' }).fill('second needle')
  await expect(page).toHaveURL(/type=Playlists/)
  await expect.poll(() => operations('second needle')).toEqual(['audius/playlists'])
  await expect(page.getByRole('link', { name: 'View Needle Playlist' })).toBeVisible()
  expect(operations()).toEqual([...searchActions, 'audius/artists', 'audius/playlists'].sort())

  await page.goto('/search?q=fresh+needle&type=Playlists')
  await expect(page.getByRole('link', { name: 'View Needle Playlist' })).toBeVisible()
  expect(operations('fresh needle')).toEqual(['audius/playlists'])
})

test('fetches artist and album details only after a card is opened', async ({ page }) => {
  const requests = await recordCatalogRequests(page)
  const detailRequests = () => requests.filter((request) => request.query === null).map((r) => r.action)
  await page.goto('/search?q=needle')
  const artistCard = page.getByRole('link', { name: 'View Needle Artist' })
  const albumCard = page.getByRole('link', { name: 'View Needle Album' })
  await artistCard.hover()
  await artistCard.focus()
  await albumCard.hover()
  await albumCard.focus()
  await page.waitForLoadState('networkidle')
  expect(detailRequests()).toEqual([])

  await albumCard.click()
  await expect(page.getByRole('heading', { name: 'Needle Album', exact: true })).toBeVisible()
  expect(detailRequests()).toEqual(['audius/playlist'])

  await page.goBack()
  await artistCard.click()
  await expect(page.getByRole('heading', { name: 'Needle Artist', exact: true })).toBeVisible()
  expect(detailRequests().sort()).toEqual(
    [
      'audius/playlist',
      'audius/artist',
      'audius/artistTracks',
      'audius/artistAlbums',
      'audius/related',
    ].sort(),
  )
})
