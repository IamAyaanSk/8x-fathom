# 0023. Theme fonts are self-hosted from @fontsource

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The theme in `@repo/ui-web` named Antic (sans), Signifier (serif) and JetBrains Mono, but loaded none of them, so the app rendered in whatever system font the browser had. Antic ships one weight, so headings set in `font-semibold` would be synthesised bold, and Signifier is a paid font we hold no licence for. Meanwhile `index.html` and `globals.css` loaded Fira Code and Architects Daughter from Google Fonts, and `globals.css` imported Inter. Nothing used any of these.

## Decision

- **Sans:** Hanken Grotesk, a variable font covering weights 100 to 900, for all UI and marketing text.
- **Mono:** JetBrains Mono, a variable font, for timestamps and code. This is the font the theme already named.
- **Serif:** no web font. `--font-serif` is Georgia, used only for the decorative quote marks on the login page.
- **Loading:** fonts are bundled from `@fontsource-variable/*` and imported in `globals.css`. There are no requests to Google Fonts.
- **One source:** the font tokens live only in the `@theme` block of `globals.css`, not repeated in `:root` and `.dark`.

## Consequences

- Text renders the same on every machine, and headings use real weights.
- No third-party font requests, so no extra origin and no visitor IPs sent to Google.
- The bundle gains about 75 KB of Latin woff2. Other subsets load only when a page uses their characters.
- Changing a font is a dependency change in `ui-web` plus one token edit.
