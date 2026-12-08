import { LandingCta } from '#components/landing/landing-cta'

type LandingClosingProps = {
  isAuthenticated: boolean
}

function LandingClosing({ isAuthenticated }: LandingClosingProps) {
  return (
    <section className="border-border/60 border-t">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 py-24 sm:px-8 sm:py-32 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="max-w-[18ch] text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Connect your calendar once. Your next call comes with notes.
          </h2>
          <p className="text-muted-foreground mt-4">
            Works with Google Meet and Google Calendar.
          </p>
        </div>
        <LandingCta isAuthenticated={isAuthenticated} />
      </div>
    </section>
  )
}

export { LandingClosing }
