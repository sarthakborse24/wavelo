// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

const owner = '00000000-0000-4000-8000-000000000001'
const stranger = '00000000-0000-4000-8000-000000000002'
const playlist = '00000000-0000-4000-8000-000000000003'
const first = 'audius:first'
const second = 'audius:second'
let db: PGlite
beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema storage;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text, owner_id text);
    alter table storage.objects enable row level security;
    create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
    create publication supabase_realtime;
    grant usage on schema auth, storage to anon,authenticated,service_role;
  `)
  await db.exec(
    await readFile(new URL('../../supabase/migrations/0001_init.sql', import.meta.url), 'utf8'),
  )
  await db.exec(await readFile(new URL('../../supabase/seed.sql', import.meta.url), 'utf8'))
  await db.query('insert into auth.users values ($1,$2,$3),($4,$5,$6)', [
    owner,
    'owner@example.com',
    { name: 'Owner' },
    stranger,
    'stranger@example.com',
    { name: 'Stranger' },
  ])
}, 20000)
afterAll(async () => {
  await db?.close()
})
async function as(role: 'authenticated' | 'anon' | 'service_role', id = '') {
  await db.exec('reset role; set role ' + role)
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
}
describe('database migration', () => {
  test('guards ownership, isolates private playlists and serializes track order', async () => {
    await as('authenticated', owner)
    expect((await db.query('select display_name from profiles')).rows).toEqual([
      { display_name: 'Owner' },
    ])
    await db.query('insert into playlists(id,name) values ($1,$2)', [playlist, 'Road trip'])
    for (const id of [first, second]) {
      await db.query('select record_track_snapshot($1)', [
        {
          id,
          provider: 'audius',
          title: id,
          artists: [],
          durationMs: 60000,
          artworkUrl: {},
          playbackType: 'full',
          sourceUrl: 'https://audius.co/',
        },
      ])
      await db.query("select change_playlist_track($1,$2,'add')", [playlist, id])
    }
    await db.query('select reorder_playlist($1,$2)', [playlist, [second, first]])
    expect((await db.query('select track_id from playlist_tracks order by position')).rows).toEqual([
      { track_id: second },
      { track_id: first },
    ])
    await as('authenticated', stranger)
    expect((await db.query('select id from playlists')).rows).toEqual([])
    expect((await db.query('select id from tracks_cache')).rows).toEqual([])
    await expect(
      db.query("select change_playlist_track($1,$2,'remove')", [playlist, first]),
    ).rejects.toThrow('Playlist is unavailable')
    await as('authenticated', owner)
    await db.query('update playlists set is_public=true where id=$1', [playlist])
    await as('anon')
    expect((await db.query('select id from playlists')).rows).toEqual([{ id: playlist }])
    expect((await db.query('select track_id from playlist_tracks order by position')).rows).toEqual([
      { track_id: second },
      { track_id: first },
    ])
    expect((await db.query('select id from tracks_cache order by id')).rows).toEqual([
      { id: first },
      { id: second },
    ])
  })
  test('reserves a shared MusicBrainz slot only for the service role', async () => {
    await as('authenticated', owner)
    await expect(db.query('select claim_musicbrainz_slot()')).rejects.toThrow('permission denied')
    await as('service_role')
    expect((await db.query('select claim_musicbrainz_slot() as allowed')).rows).toEqual([
      { allowed: true },
    ])
    expect((await db.query('select claim_musicbrainz_slot() as allowed')).rows).toEqual([
      { allowed: false },
    ])
  })
})
