import { PlayIcon } from 'lucide-react'
import { useState } from 'react'

const WALKTHROUGH_VIDEO = {
  id: '7LFHFsIpDkQ',
  title: '8x Fathom product walkthrough',
  width: 1280,
  height: 720
} as const

// youtube-nocookie sets no cookies until the visitor presses play.
const _EMBED_SRC = `https://www.youtube-nocookie.com/embed/${WALKTHROUGH_VIDEO.id}?autoplay=1&rel=0&playsinline=1`
const _THUMBNAIL_SRC = `https://i.ytimg.com/vi_webp/${WALKTHROUGH_VIDEO.id}/maxresdefault.webp`

function LandingWalkthrough() {
  // The YouTube player loads only on click, so the page never pays for its
  // scripts unless someone wants to watch.
  const [isPlayerLoaded, setIsPlayerLoaded] = useState(false)

  return (
    <section
      id="walkthrough"
      className="border-border/60 scroll-mt-16 border-t"
    >
      <div className="mx-auto w-full max-w-6xl px-5 py-24 sm:px-8 sm:py-32">
        <h2 className="max-w-[20ch] text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Watch it on a real call
        </h2>
        <p className="text-muted-foreground mt-5 max-w-2xl leading-relaxed text-pretty">
          A full walkthrough, with sound: the notetaker joins a Google Meet
          call, records it, and the notes are waiting in the app afterwards.
        </p>

        <div className="border-border/60 bg-card mt-14 rounded-2xl border p-1.5">
          <div className="border-border/40 bg-muted relative aspect-video overflow-hidden rounded-xl border">
            {isPlayerLoaded ? (
              <iframe
                src={_EMBED_SRC}
                title={WALKTHROUGH_VIDEO.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="absolute inset-0 size-full"
              />
            ) : (
              <button
                type="button"
                onClick={() => setIsPlayerLoaded(true)}
                aria-label={`Play video: ${WALKTHROUGH_VIDEO.title}`}
                className="group focus-visible:ring-ring absolute inset-0 size-full cursor-pointer focus-visible:ring-2 focus-visible:outline-none"
              >
                <img
                  src={_THUMBNAIL_SRC}
                  alt=""
                  width={WALKTHROUGH_VIDEO.width}
                  height={WALKTHROUGH_VIDEO.height}
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover"
                />
                <span className="bg-background/10 group-hover:bg-background/0 absolute inset-0 transition-colors" />
                <span className="bg-primary text-primary-foreground absolute top-1/2 left-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-lg transition-transform group-hover:scale-105 sm:size-20">
                  <PlayIcon
                    aria-hidden
                    className="ml-1 size-7 fill-current sm:size-8"
                  />
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

export { LandingWalkthrough }
