import { cn } from '@repo/ui-web/lib/utils'

const SCREENSHOTS = {
  meetingSummary: {
    src: '/landing/meeting-summary.webp',
    width: 2400,
    height: 1288
  },
  upcomingCalls: {
    src: '/landing/upcoming-calls.webp',
    width: 1200,
    height: 901
  },
  liveCall: { src: '/landing/live-call.webp', width: 833, height: 625 },
  transcript: { src: '/landing/transcript.webp', width: 1200, height: 901 },
  askFathom: { src: '/landing/ask-fathom.webp', width: 1600, height: 1072 }
} as const

type LandingScreenshotProps = {
  name: keyof typeof SCREENSHOTS
  alt: string
  priority?: boolean
  className?: string
}

function LandingScreenshot({
  name,
  alt,
  priority = false,
  className
}: LandingScreenshotProps) {
  const { src, width, height } = SCREENSHOTS[name]

  return (
    <div
      className={cn(
        'border-border/60 bg-card rounded-2xl border p-1.5',
        className
      )}
    >
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        className="border-border/40 h-auto w-full rounded-xl border"
      />
    </div>
  )
}

export { LandingScreenshot }
