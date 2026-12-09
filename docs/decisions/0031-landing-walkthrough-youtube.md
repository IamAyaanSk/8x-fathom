# 0031. Landing walkthrough embedded from YouTube, loaded on click

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

The landing page needs a full product walkthrough with sound, next to the short muted loop in the hero ([0029](0029-landing-demo-video.md)). The walkthrough is long and has a voice track, so self-hosting it would add a large binary to git and many megabytes of Vercel bandwidth per view. The README links to the same video and cannot embed a player.

## Decision

- The walkthrough is hosted on YouTube (`7LFHFsIpDkQ`) and shown in its own `#walkthrough` section by `LandingWalkthrough`.
- The section first renders YouTube's thumbnail and a play button. The iframe mounts only on click, from `youtube-nocookie.com` with `autoplay=1&rel=0`, so the page loads no YouTube scripts or cookies until a visitor asks to watch.
- The hero keeps its self-hosted muted loop from [0029](0029-landing-demo-video.md). The objections to YouTube there (branding and controls on a silent background loop) do not apply to a video people choose to watch with sound.
- The README shows the same thumbnail as a link to the video.

## Consequences

- No new binaries in git and no Vercel bandwidth for the walkthrough.
- The landing page depends on YouTube for this section, and the thumbnail is hotlinked from `i.ytimg.com`. A Content Security Policy on the web app would need `frame-src https://www.youtube-nocookie.com` and `img-src https://i.ytimg.com`.
- A new walkthrough means changing the video id in `landing-walkthrough.tsx` and the README.
