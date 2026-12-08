import { buttonVariants } from '@repo/ui-web/components/button'
import { cn } from '@repo/ui-web/lib/utils'
import { Link } from '@tanstack/react-router'

import { GoogleMark } from '#components/auth/google-mark'

type LandingCtaProps = {
  isAuthenticated: boolean
}

const CTA_CLASS = cn(buttonVariants({ size: 'lg' }), 'h-11 px-5 font-semibold')

function LandingCta({ isAuthenticated }: LandingCtaProps) {
  if (isAuthenticated) {
    return (
      <Link to="/meetings" className={CTA_CLASS}>
        Open your meetings
      </Link>
    )
  }

  return (
    <Link to="/login" className={cn(CTA_CLASS, 'gap-2.5 pl-1.5')}>
      <span className="bg-foreground flex size-8 items-center justify-center rounded-full">
        <GoogleMark />
      </span>
      Sign in with Google
    </Link>
  )
}

export { LandingCta }
