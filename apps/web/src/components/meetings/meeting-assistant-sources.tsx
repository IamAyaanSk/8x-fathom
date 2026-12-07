import { Link } from '@tanstack/react-router'
import { Play, Video } from 'lucide-react'

import { formatMeetingDetailDate } from '#lib/format-meeting-detail-date'
import { formatPlaybackTimestamp } from '#lib/format-playback-timestamp'
import type { MeetingAssistantSource } from '#lib/meeting-assistant-sources'

/** The meeting open beside the chat, so its moments play in place. */
type MeetingAssistantPlayback = {
  meetingId: string
  onSeek: (timestampSec: number) => void
}

type MeetingAssistantNavigation = {
  playback?: MeetingAssistantPlayback
  /** Called before leaving for another meeting, e.g. to close a sheet. */
  onNavigate?: () => void
}

const _MOMENT_CLASSES =
  'bg-primary/10 text-primary hover:bg-primary/15 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 align-baseline font-mono text-[11px] font-medium tabular-nums transition-colors'

function MeetingAssistantMomentLink({
  meetingId,
  timestampSec,
  playback,
  onNavigate
}: MeetingAssistantNavigation & { meetingId: string; timestampSec: number }) {
  const label = formatPlaybackTimestamp(timestampSec)
  const content = (
    <>
      <Play aria-hidden className="size-2.5 fill-current" />
      {label}
    </>
  )

  if (playback?.meetingId === meetingId) {
    return (
      <button
        type="button"
        className={_MOMENT_CLASSES}
        aria-label={`Play from ${label}`}
        onClick={() => {
          playback.onSeek(timestampSec)
        }}
      >
        {content}
      </button>
    )
  }

  return (
    <Link
      to="/meetings/$meetingId"
      params={{ meetingId }}
      search={{ t: timestampSec }}
      className={_MOMENT_CLASSES}
      aria-label={`Open the meeting at ${label}`}
      onClick={onNavigate}
    >
      {content}
    </Link>
  )
}

function MeetingAssistantSources({
  sources,
  playback,
  onNavigate
}: MeetingAssistantNavigation & { sources: MeetingAssistantSource[] }) {
  return (
    <section aria-label="Sources" className="flex flex-col gap-1.5">
      <h4 className="text-muted-foreground text-[11px] font-medium tracking-wider uppercase">
        Sources
      </h4>
      <ul className="flex flex-col gap-1.5">
        {sources.map((source) => {
          const isOpen = playback?.meetingId === source.meetingId
          const title = source.meetingTitle.trim() || 'Untitled call'

          return (
            <li
              key={source.meetingId}
              className="border-border/70 bg-card flex items-center gap-2.5 rounded-lg border px-2.5 py-2"
            >
              <span className="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-md">
                <Video aria-hidden className="size-3.5" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                {isOpen ? (
                  <span className="text-foreground truncate text-xs font-medium">
                    {title}
                  </span>
                ) : (
                  <Link
                    to="/meetings/$meetingId"
                    params={{ meetingId: source.meetingId }}
                    className="text-foreground truncate text-xs font-medium hover:underline"
                    onClick={onNavigate}
                  >
                    {title}
                  </Link>
                )}
                <span className="text-muted-foreground text-[11px]">
                  {formatMeetingDetailDate(source.meetingStartTime)}
                  {isOpen ? ' · This call' : null}
                </span>
              </div>
              {source.timestampsSec.length > 0 ? (
                <div className="flex shrink-0 flex-wrap justify-end gap-1">
                  {source.timestampsSec.map((timestampSec) => (
                    <MeetingAssistantMomentLink
                      key={timestampSec}
                      meetingId={source.meetingId}
                      timestampSec={timestampSec}
                      playback={playback}
                      onNavigate={onNavigate}
                    />
                  ))}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export { MeetingAssistantMomentLink, MeetingAssistantSources }
export type { MeetingAssistantNavigation, MeetingAssistantPlayback }
