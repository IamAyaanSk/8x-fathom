# 0025. The assistant chat has a size limit

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The Ask Fathom chat keeps no history on the server. Each request carries the whole conversation, tool results included, and the tools of [0018](0018-meeting-assistant-tools.md) return a lot: up to 60 transcript turns per read, and up to 6 tool steps per question. After a few questions the body passed the 100 KB default limit of the JSON parser. The server answered 500 and every later message failed the same way.

## Decision

- The assistant route parses bodies up to `MEETING_ASSISTANT_MAX_REQUEST_BYTES` (250 KB), defined in `api-contract`. Every other route keeps the 100 KB default.
- A body over any limit answers 413 instead of 500.
- The web measures the conversation between replies. Once one more message would not fit, keeping 8 KB of room for it, the panel says the chat is full, offers New chat and disables the composer.

## Consequences

- Long conversations end with a clear prompt to start over instead of failing.
- A conversation holds only as much context as fits in 250 KB. Keeping history on the server would lift this, at the cost of storing chats.
- The limit lives in one constant, read by both the server and the web.
