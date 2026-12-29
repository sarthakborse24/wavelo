import { Link, useLocation } from 'react-router-dom'
import { appName } from '@/config'
const contact = import.meta.env.VITE_CONTACT_EMAIL
export default function Legal() {
  const { pathname } = useLocation()
  if (pathname === '/terms')
    return (
      <article className="legal">
        <h1>Terms</h1>
        <p>
          {appName} helps listeners discover tracks and catalog information supplied by independent music
          providers.
        </p>
        <h2>Music and rights</h2>
        <p>
          Streaming availability depends on each source. Follow the original provider’s terms and any
          license shown on the track page. Apple previews open on Apple’s site. MusicBrainz supplies
          catalog metadata.
        </p>
        <h2>Accounts and playlists</h2>
        <p>
          You’re responsible for your account and for having permission to use any artwork you upload.
          Public playlists are visible to anyone with their link. Availability may change when an artist
          or provider removes a track.
        </p>
        <p>{appName} is not affiliated with Spotify.</p>
        <Link className="link-button" to="/contact">
          Contact and copyright
        </Link>
      </article>
    )
  if (pathname === '/privacy')
    return (
      <article className="legal">
        <h1>Privacy</h1>
        <p>
          When you sign in, the app stores your profile, playlists, likes, follows, saved albums,
          listening history, settings, and recent searches in Supabase.
        </p>
        <p>
          Your browser stores playback settings, queue, listening position and, for guests, recent
          searches and listening history. Music and artwork providers receive requests when their
          resources are loaded. Uploaded images use publicly accessible asset URLs.
        </p>
        <h2>Advertising</h2>
        <p>
          We use Google AdSense. Google and other advertising partners may place or read cookies
          in your browser and use web beacons, IP addresses, or other identifiers to serve and
          measure ads.{' '}
          <a className="link-button" href="https://policies.google.com/technologies/partner-sites">
            How Google uses data on partner sites
          </a>
        </p>
        <p>
          You can clear listening history from History and delete your account and uploaded media from
          Settings.
        </p>
        <Link className="link-button" to="/settings">
          Open settings
        </Link>
      </article>
    )
  return (
    <article className="legal">
      <h1>DMCA &amp; Contact</h1>
      <p>
        To report copyrighted material, include the work at issue, the {appName} URL, the original
        source, your contact information, and the basis for your request. You can also use the original
        provider link on each track to contact the provider.
      </p>
      {contact ? (
        <p>
          <a className="link-button" href={'mailto:' + contact}>
            Email {contact}
          </a>
        </p>
      ) : (
        <p>A site operator contact address has not been configured.</p>
      )}
    </article>
  )
}
