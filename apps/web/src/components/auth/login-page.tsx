import { Button } from '@repo/ui-web/components/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@repo/ui-web/components/card'
import { Link } from '@tanstack/react-router'

import { AuthShell } from '#components/auth/auth-shell'
import { GoogleMark } from '#components/auth/google-mark'

const DEMO_CONFIGURED =
  !!import.meta.env.VITE_DEMO_USER_EMAIL &&
  !!import.meta.env.VITE_DEMO_USER_PASSWORD

function LoginPage() {
  return (
    <AuthShell>
      <Card className="mx-auto w-full max-w-md rounded-2xl">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Sign in to 8x Fathom</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Button
            type="button"
            size="lg"
            className="bg-foreground/50 text-background w-full cursor-not-allowed opacity-60"
            disabled
          >
            <GoogleMark />
            Continue with Google
          </Button>
          <p className="text-muted-foreground text-center text-xs">
            Sign-in is disabled while live services are offline to save server
            costs.
          </p>
          {DEMO_CONFIGURED ? <DemoSignIn /> : null}
          <p className="text-muted-foreground text-center text-xs leading-relaxed">
            By continuing, you agree to our{' '}
            <Link
              to="/terms"
              className="text-foreground underline-offset-4 hover:underline"
            >
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link
              to="/privacy"
              className="text-foreground underline-offset-4 hover:underline"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </AuthShell>
  )
}

function DemoSignIn() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="bg-border h-px flex-1" />
        <span className="text-muted-foreground text-xs font-medium">
          or try without signing up
        </span>
        <span className="bg-border h-px flex-1" />
      </div>
      <button
        type="button"
        disabled
        className="bg-demo/10 text-demo-foreground border-demo/40 flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold opacity-50"
      >
        <span className="text-base leading-none">🧪</span>
        Continue as demo user to explore
      </button>
      <p className="text-muted-foreground text-center text-xs">
        Demo access is temporarily disabled while live services are offline.
      </p>
    </div>
  )
}

export { LoginPage }
