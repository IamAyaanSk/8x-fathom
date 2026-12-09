import { cn } from '@repo/ui-web/lib/utils'
import { useEffect, useRef } from 'react'

const DEMO_VIDEO = {
  poster: '/landing/demo-v1-poster.webp',
  mobileSrc: '/landing/demo-v1-720.mp4',
  desktopSrc: '/landing/demo-v1-1080.mp4',
  width: 1920,
  height: 1080
} as const

const _MOBILE_MEDIA_QUERY = '(max-width: 768px)'
const _REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

type LandingDemoVideoProps = {
  className?: string
}

function LandingDemoVideo({ className }: LandingDemoVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) {
      return
    }

    if (window.matchMedia(_REDUCED_MOTION_QUERY).matches) {
      video.pause()
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          // Autoplay can be blocked (e.g. low-power mode); the poster stays.
          video.play().catch(() => undefined)
        } else {
          video.pause()
        }
      },
      { threshold: 0.25 }
    )
    observer.observe(video)

    return () => {
      observer.disconnect()
    }
  }, [])

  return (
    <div
      className={cn(
        'border-border/60 bg-card rounded-2xl border p-1.5',
        className
      )}
    >
      <video
        ref={videoRef}
        poster={DEMO_VIDEO.poster}
        width={DEMO_VIDEO.width}
        height={DEMO_VIDEO.height}
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        aria-label="Product demo of 8x Fathom: a bot joins a Google Meet call, records it, and the app shows the summary, action items, transcript and Ask Fathom"
        className="border-border/40 bg-muted aspect-video h-auto w-full rounded-xl border"
      >
        <source
          src={DEMO_VIDEO.mobileSrc}
          type="video/mp4"
          media={_MOBILE_MEDIA_QUERY}
        />
        <source src={DEMO_VIDEO.desktopSrc} type="video/mp4" />
      </video>
    </div>
  )
}

export { LandingDemoVideo }
