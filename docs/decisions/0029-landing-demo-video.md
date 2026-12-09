# 0029. Landing demo video served as static files from Vercel

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

The landing hero shows a 2:24 product demo (1920×1080, 24 fps) in place of a screenshot. The source file is 12.8 MB. It plays muted, loops and has no controls, so its audio is never heard. It must not slow the first paint or download on pages where nobody sees it.

## Decision

- The video is encoded to H.264 MP4 with no audio track and `+faststart`: `demo-v1-1080.mp4` (about 8 MB) and `demo-v1-720.mp4` (about 4 MB), plus a first-frame `demo-v1-poster.webp`. All three are in `apps/web/public/landing/`.
- `LandingDemoVideo` picks the 720p source at 768px and below. It plays only while at least 25% of the video is on screen and stays on the poster under `prefers-reduced-motion`.
- Vercel's CDN serves the files with byte-range support. `vercel.json` marks `/landing/demo-*` as `immutable` for a year, so a changed video takes a new version in its name (`demo-v2-*`).
- The source file is kept outside the repo.

## Consequences

- No new infrastructure, but about 12 MB of binaries sit in git, and each video change adds more.
- Every full view counts against Vercel bandwidth (about 4–8 MB each).
- Rejected: a public R2 bucket (needs a bucket, a custom domain and an env var, for little gain at this traffic) and YouTube or Vimeo (third-party branding and an iframe player, and no clean muted loop without controls).
