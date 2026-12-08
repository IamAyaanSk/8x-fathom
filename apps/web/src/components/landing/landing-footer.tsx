import { Link } from '@tanstack/react-router'

import { BrandMark } from '#components/layout/brand-mark'
import { MadeWithLoveByAyaan } from '#components/layout/made-with-love-by-ayaan'

function LandingFooter() {
  return (
    <footer className="border-border/60 border-t">
      <div className="text-muted-foreground mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-10 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <Link to="/" aria-label="8x Fathom home" className="text-foreground">
          <BrandMark />
        </Link>
        <nav className="flex gap-6">
          <Link
            to="/privacy"
            className="hover:text-foreground transition-colors"
          >
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-foreground transition-colors">
            Terms
          </Link>
        </nav>
        <MadeWithLoveByAyaan />
      </div>
    </footer>
  )
}

export { LandingFooter }
