import { describe, expect, it, vi } from 'vitest'
import { normalizeAudius } from '@/services/providers/audius'
import { normalizeJamendo } from '@/services/providers/jamendo'
import { normalizeItunes } from '@/services/providers/itunes'
import { normalizeMusicBrainz } from '@/services/providers/musicbrainz'
import { mergeTracks, searchCatalog } from '@/services/catalog'
import { handler } from '../../netlify/lib/catalog'

describe('provider boundaries', () => {
  const audius = {
    id: 'abc',
    title: 'Café',
    duration: 60,
    user: { id: 'x', name: 'The Artist', handle: 'the-artist' },
    is_streamable: true,
  }
  it('does not construct streams for gated tracks', () => {
    const track = normalizeAudius({ ...audius, is_stream_gated: true })
    expect(track.playbackType).toBe('none')
    expect(track.streamUrl).toBeUndefined()
  })
  it('uses the public album permalink when a track supplies a numeric Audius album ID', () => {
    const track = normalizeAudius({
      ...audius,
      album_backlink: { playlist_id: 42, playlist_name: 'Night', permalink: '/the-artist/album/night' },
    })
    expect(track.album?.id).toBe('audius:release.the-artist~night')
  })
  it('retains license attribution on playable Jamendo music', () => {
    const raw = {
      id: '1',
      name: 'Open song',
      artist_id: '2',
      artist_name: 'Open artist',
      duration: 60,
      audio: 'https://prod-1.storage.jamendo.com/stream',
      shareurl: 'https://www.jamendo.com/track/1',
    }
    expect(normalizeJamendo(raw).playbackType).toBe('none')
    const license = 'https://creativecommons.org/licenses/by/4.0/'
    expect(normalizeJamendo({ ...raw, license_ccurl: license })).toMatchObject({
      license,
      playbackType: 'full',
      durationMs: 60000,
    })
  })
  it('keeps iTunes previews on their official destination', () => {
    expect(
      normalizeItunes({
        wrapperType: 'track',
        trackName: 'Café',
        trackId: 4,
        previewUrl: 'https://example.com/clip',
        artistName: 'The Artist',
        trackViewUrl: 'https://music.apple.com/',
      }),
    ).toMatchObject({
      playbackType: 'preview',
      promotionalPreview: true,
      sourceUrl: 'https://music.apple.com/',
    })
    const full = normalizeAudius(audius)
    const metadata = normalizeMusicBrainz({
      id: 'z',
      title: 'Cafe',
      'artist-credit': [{ artist: { id: 'a', name: 'the ARTIST' } }],
    })
    expect(mergeTracks([metadata, full])).toEqual([full])
  })
  it('keeps the catalog usable during upstream failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    try {
      const data = await searchCatalog('Fragments')
      expect(data.partial).toBe(true)
      expect(data.tracks[0]?.id).toBe('audius:V66vyPP')
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('validates proxy methods, operations and IDs before calling providers', async () => {
    expect((await handler({ headers: {}, httpMethod: 'POST' })).statusCode).toBe(405)
    expect(
      (
        await handler({
          headers: {},
          httpMethod: 'GET',
          queryStringParameters: { provider: 'constructor', action: 'search', q: 'test' },
        })
      ).statusCode,
    ).toBe(400)
    expect(
      (
        await handler({
          headers: {},
          httpMethod: 'GET',
          queryStringParameters: { provider: 'audius', action: 'track', id: '../users' },
        })
      ).statusCode,
    ).toBe(400)
  })
})
