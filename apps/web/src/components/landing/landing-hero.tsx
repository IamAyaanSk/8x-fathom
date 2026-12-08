import { buttonVariants } from '@repo/ui-web/components/button'

import { LandingCta } from '#components/landing/landing-cta'
import { LandingMeetingTimeline } from '#components/landing/landing-meeting-timeline'
import { LandingScreenshot } from '#components/landing/landing-screenshot'

type LandingHeroProps = {
  isAuthenticated: boolean
}

function LandingHero({ isAuthenticated }: LandingHeroProps) {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 pt-20 pb-24 sm:px-8 sm:pt-28 sm:pb-32">
      <h1 className="max-w-[16ch] text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
        Notes for every Google Meet call, written for you.
      </h1>
      <p className="text-muted-foreground mt-6 max-w-xl text-lg leading-relaxed text-pretty">
        8x Fathom joins the calls on your calendar, records them, and sends back
        a summary with action items tied to the moment they were said.
      </p>
      <div className="mt-9 flex flex-wrap items-center gap-3">
        <LandingCta isAuthenticated={isAuthenticated} />
        <a
          href="#how-it-works"
          className={buttonVariants({ variant: 'ghost', size: 'lg' })}
        >
          See how it works
        </a>
      </div>

      <LandingScreenshot
        name="meetingSummary"
        alt="A recorded call in 8x Fathom: the AI summary with key takeaways and action items beside the video, highlights and scratchpad notes"
        priority
        className="mt-16 sm:mt-20"
      />
      <div className="mt-10">
        <LandingMeetingTimeline />
      </div>
    </section>
  )
}

export { LandingHero }
