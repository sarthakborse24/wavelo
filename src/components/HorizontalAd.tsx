import { useEffect, useRef } from 'react'

type AdSenseWindow = Window & { adsbygoogle?: Record<string, never>[] }

export function HorizontalAd() {
  const slot = useRef<HTMLModElement>(null)
  const requested = useRef(false)

  useEffect(() => {
    if (!slot.current || requested.current) return

    requested.current = true
    const adWindow = window as AdSenseWindow
    const queue = (adWindow.adsbygoogle ??= [])
    try {
      queue.push({})
    } catch {
      // An unavailable ad should never interrupt the music page.
      slot.current.hidden = true
    }
  }, [])

  if (!import.meta.env.PROD) return null

  return (
    <aside className="horizontal-ad" aria-label="Advertisements">
      <div className="horizontal-ad-label" aria-hidden="true">
        Advertisements
      </div>
      <ins
        ref={slot}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client="ca-pub-4104960288507057"
        data-ad-slot="5870517468"
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  )
}
