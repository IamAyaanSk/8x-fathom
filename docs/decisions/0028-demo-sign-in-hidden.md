# 0028. Demo sign-in hidden from the login page

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

The login page offered "Continue as demo user" next to Google sign-in ([0006](0006-demo-account.md)). The landing page now shows the product in a demo video ([0029](0029-landing-demo-video.md)), so visitors no longer need the demo account to see the product, and the public button is no longer wanted.

## Decision

- The demo sign-in block in `apps/web/src/components/auth/login-page.tsx` is commented out, not deleted.
- Everything else in [0006](0006-demo-account.md) stands: the demo user, its seed, `signInAsDemo`, `useIsDemoUser`, the server's demo guards and the worker exclusions.

## Consequences

- To bring the button back, uncomment the marked block. No other change is needed.
- A demo session can still be started from code or with the credentials, so the demo guards stay required for every new mutation or worker task.
