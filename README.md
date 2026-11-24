# Wavelo

A music discovery and streaming app for independent and openly licensed music. Browse as a guest or sign in to sync playlists, likes, follows, saved albums, and history.

## Run locally

Use Node.js 22 or newer and npm.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. The Vite server runs the same metadata proxy as Netlify. The app includes a small Audius metadata snapshot for immediate discovery. Live browsing and streams need network access. Visit `/styleguide` to see the design tokens and shared components.

Copy `.env.example` to `.env.local` to enable accounts and optional catalog providers. Restart Vite after changing environment variables. Change the app name in `src/config.ts` or set `VITE_APP_NAME` for a deployment override.

## Get your free API keys

| Service                                                    | Setup                                                                                                                                                           | Values                                                            |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [Supabase](https://supabase.com/dashboard)                 | Create a project. Copy the project URL and publishable key from **Connect**. Legacy anon keys also work.                                                        | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`                     |
| [Audius](https://api.audius.co/plans)                      | Public endpoints work within anonymous limits where supported. Register a developer app for a free API key if needed.                                           | `AUDIUS_API_KEY` on the server                                    |
| [Jamendo](https://developer.jamendo.com/v3.0/tracks)       | Register an API application and review the usage terms for the intended deployment. Copy its client ID.                                                         | `JAMENDO_CLIENT_ID` on the server                                 |
| [MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API) | Set a real operator website or email in the HTTP User-Agent. Production also uses a restricted RPC to enforce one request per second across function instances. | `MUSICBRAINZ_CONTACT` and server-only `SUPABASE_SERVICE_ROLE_KEY` |

Set `VITE_CONTACT_EMAIL` to the site operator’s copyright and privacy contact before publishing.

## Supabase

1. Apply [the migration](supabase/migrations/0001_init.sql) in a new project using the SQL editor or the [Supabase CLI](https://supabase.com/docs/guides/local-development/overview). The [seed](supabase/seed.sql) adds one public catalog snapshot.
2. Under **Authentication → URL Configuration**, set the deployed site URL and allow the local origin, the deployed origin and its app paths, and the intended Netlify preview URLs. Allow `/reset-password` on each environment. Use a separate Supabase project for shared previews if they need test accounts.
3. Under **Authentication → Providers**, enable email and optionally Google. For Google, create a web OAuth client and use the callback URL displayed by Supabase. Save the Google client ID and secret in Supabase. [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
4. Check the `avatars` and `playlist-covers` buckets and the `supabase_realtime` publication after migration. The application checks ownership through RLS. Uploaded image URLs are public. A private playlist protects its metadata and tracks.

## Deploy to Netlify

1. Push this workspace to a GitHub repository. Commit messages use Conventional Commits, for example `feat: build Wavelo music discovery app`.
2. Import that repository into Netlify and select its production branch. [netlify.toml](netlify.toml) configures the Vite build, Functions, API and SPA routing, and security headers.
3. Set the browser-public variables in Netlify's Build scope. Set API keys, contact identifier, and the Supabase service role key only in the Functions scope. If MusicBrainz is enabled, add `SUPABASE_URL` to the Functions scope and apply the migration first.
4. Save an appropriate `VITE_CONTACT_EMAIL` and configure Supabase redirect URLs. If using a custom Supabase domain, add its HTTPS and WSS origins to the CSP.
5. Deploy and verify sign-in, a public playlist viewed while signed out, and audio playback. Opening a GitHub PR against the connected production branch starts a [Netlify Deploy Preview](https://docs.netlify.com/deploy/deploy-types/deploy-previews/). GitHub Actions verifies each PR independently.

## Architecture

```mermaid
flowchart LR
    UI[React routes and components] --> Q[TanStack Query]
    Q --> Catalog[Provider adapters and catalog merge]
    Catalog --> Proxy[Netlify metadata functions]
    Proxy --> APIs[Audius, Jamendo, Apple, MusicBrainz]
    Q --> DB[Supabase Auth, Postgres, Storage and Realtime]
    UI --> Store[Zustand queue and preferences]
    Store --> Audio[Single audio element]
    Audio --> Sources[Provider stream URLs]
    Audio --> History[Listening threshold]
    History --> DB
```

The metadata gateway allowlists operations, bounds inputs, deduplicates in-flight requests, and uses per-instance and Netlify CDN caching. The MusicBrainz RPC grants an atomic request slot. Postgres serializes playlist order changes per playlist. The PWA stores its app shell and bundled artwork for offline navigation while audio is streamed from its provider.

## Playback and provider decisions

| Source      | Playback and attribution                                                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Audius      | Full streams for playable, public, ungated tracks. Artwork and playback link to the original upload.                                                                                                                                                                                             |
| Jamendo     | Full streams for tracks with a valid Creative Commons license link. The track page links to the license and original source. Streaming quality applies to Jamendo URLs that expose the format option.                                                                                            |
| Apple       | Search metadata and links to Apple-hosted previews. Apple restricts promotional clips and artwork to store promotion, so previews stay on Apple and outside the queue. [Apple Search API terms](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/) |
| MusicBrainz | Metadata and Cover Art Archive images. No audio.                                                                                                                                                                                                                                                 |

The single playback element fades out and in between tracks when the setting is enabled. Overlapping crossfade would require concurrent playback. The synced frequency visualizer requires CORS-readable media, with animated equalizer bars used for other streams. Resume restores position, volume, and queue while waiting for a play action. Next-track warmup opens a connection and avoids prefetching audio bytes. Listening history counts active playback, skipping seek jumps.

Discovery mixes and artwork fallbacks use original generated images. The six bundled Audius entries are metadata snapshots, and trending data refreshes from Audius when available. All player track rows indicate playback availability.

## Screenshots

![Wavelo home at 1440 pixels](docs/screenshots/desktop.jpg)

[View the 360-pixel mobile layout](docs/screenshots/mobile.jpg). The Playwright checks cover 360, 768, 1024, 1440, and 1920 CSS pixels.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser smoke test covers search, playback, and an authenticated optimistic like using deterministic provider and account fixtures. The browser suite also scans both Home themes for WCAG A and AA rules. The migration test runs the SQL in Postgres and checks ownership, playlist visibility, reorder, and the shared provider rate limit. Live OAuth, storage, Realtime, and Netlify deployment checks need configured instances.
