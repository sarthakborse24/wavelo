import { useState } from 'react'
import { Heart, Play } from 'lucide-react'
import {
  Artwork,
  Avatar,
  Badge,
  Button,
  Carousel,
  Dropdown,
  EmptyState,
  IconButton,
  Modal,
  Shelf,
  Skeleton,
  Slider,
  Spinner,
  Tabs,
  Toast,
  Tooltip,
} from '@/components/ui'
import { SearchInput } from '@/components/ui/SearchInput'
import { AlbumCard, ArtistCard, PlaylistCard, TrackCard } from '@/components/cards/MusicCards'
import TrackList from '@/components/cards/TrackList'
import { featuredTracks, mixes } from '@/services/catalog'
export default function Styleguide() {
  const [modal, setModal] = useState(false),
    [tab, setTab] = useState('All'),
    [volume, setVolume] = useState(0.4),
    [search, setSearch] = useState(''),
    [toast, setToast] = useState(false)
  const track = featuredTracks[0]
  return (
    <>
      <h1>Style guide</h1>
      <Shelf title="Design tokens">
        <div className="inline-row">
          {[
            'base',
            'surface-1',
            'surface-2',
            'surface-3',
            'accent',
            'pink',
            'success',
            'danger',
            'warning',
          ].map((token) => (
            <div key={token} style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
              <div style={{ height: 28, background: 'var(--' + token + ')' }} />
              {token}
            </div>
          ))}
        </div>
      </Shelf>
      <Shelf title="Actions">
        <div className="inline-row">
          <Button onClick={() => setModal(true)}>Open dialog</Button>
          <Button variant="secondary" onClick={() => setToast(!toast)}>
            Toggle toast
          </Button>
          <Button variant="ghost">Ghost</Button>
          <Tooltip text="Like track">
            <IconButton label="Like track">
              <Heart size={18} />
            </IconButton>
          </Tooltip>
          <Dropdown trigger={<span className="button button-secondary">Menu</span>}>
            <button type="button" onClick={() => setModal(true)}>
              Open dialog
            </button>
          </Dropdown>
          <Avatar name="Wavelo" />
          <Badge tone="full">Full</Badge>
          <Badge tone="preview">Preview</Badge>
        </div>
      </Shelf>
      <Shelf title="Inputs and states">
        <SearchInput value={search} onChange={setSearch} />
        <Tabs values={['All', 'Songs', 'Artists']} value={tab} onChange={setTab} />
        <Slider label="Example volume" value={volume} onChange={setVolume} />
        <div className="inline-row mt-4">
          <Spinner />
          <Skeleton className="h-8 w-24" />
        </div>
      </Shelf>
      <Shelf title="Music cards">
        <Carousel label="card examples">
          <TrackCard track={track} />
          {track.album && <AlbumCard album={track.album} />}
          <ArtistCard artist={track.artists[0]} />
          {mixes.map((mix) => (
            <PlaylistCard
              key={mix.id}
              playlist={{
                id: 'mix:' + mix.id,
                title: mix.title,
                artworkUrl: { sm: mix.art, md: mix.art, lg: mix.art },
                tracks: mix.tracks,
              }}
            />
          ))}
        </Carousel>
      </Shelf>
      <Shelf title="Track rows">
        <TrackList tracks={featuredTracks.slice(0, 2)} />
      </Shelf>
      <Shelf title="Artwork states">
        <div className="inline-row">
          <Artwork className="w-20" />
          <Artwork src={mixes[0].art} className="w-20" />
        </div>
      </Shelf>
      <EmptyState title="No songs yet" description="Saved tracks appear here.">
        <Button>
          <Play size={14} /> Explore
        </Button>
      </EmptyState>
      {modal && (
        <Modal title="Dialog example" onClose={() => setModal(false)}>
          <p>Escape closes this dialog.</p>
        </Modal>
      )}
      <Toast>{toast ? 'Saved to your library' : null}</Toast>
    </>
  )
}
