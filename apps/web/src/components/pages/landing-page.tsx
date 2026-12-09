import { LandingAsk } from '#components/landing/landing-ask'
import { LandingClosing } from '#components/landing/landing-closing'
import { LandingFooter } from '#components/landing/landing-footer'
import { LandingHero } from '#components/landing/landing-hero'
import { LandingLifecycle } from '#components/landing/landing-lifecycle'
import { LandingNavbar } from '#components/landing/landing-navbar'
import { LandingSummary } from '#components/landing/landing-summary'
import { LandingWalkthrough } from '#components/landing/landing-walkthrough'
import { authClient } from '#lib/auth-client'

function LandingPage() {
  const { data: session } = authClient.useSession()
  const isAuthenticated = Boolean(session?.user)

  return (
    <div className="bg-background text-foreground selection:bg-primary/30 flex min-h-dvh flex-col">
      <LandingNavbar isAuthenticated={isAuthenticated} />
      <main className="flex-1">
        <LandingHero isAuthenticated={isAuthenticated} />
        <LandingLifecycle />
        <LandingSummary />
        <LandingAsk />
        <LandingWalkthrough />
        <LandingClosing isAuthenticated={isAuthenticated} />
      </main>
      <LandingFooter />
    </div>
  )
}

export { LandingPage }
