import { buttonVariants } from '@repo/ui-web/components/button'
import { Link } from '@tanstack/react-router'

import { BrandMark } from '#components/layout/brand-mark'

const NAV_LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#meeting-notes', label: 'Meeting notes' },
  { href: '#ask-fathom', label: 'Ask Fathom' },
  { href: '#walkthrough', label: 'Walkthrough' }
]

type LandingNavbarProps = {
  isAuthenticated: boolean
}

function LandingNavbar({ isAuthenticated }: LandingNavbarProps) {
  return (
    <header className="border-border/60 bg-background/80 sticky top-0 z-50 border-b backdrop-blur-md">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
        <Link to="/" aria-label="8x Fathom home">
          <BrandMark />
        </Link>

        <div className="flex items-center gap-2 sm:gap-6">
          <ul className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="text-muted-foreground hover:text-foreground text-sm transition-colors"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>

          {isAuthenticated ? (
            <Link to="/meetings" className={buttonVariants({ size: 'sm' })}>
              Your meetings
            </Link>
          ) : (
            <Link
              to="/login"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </header>
  )
}

export { LandingNavbar }
