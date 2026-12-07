import type { MeetingShareDetail } from '@repo/api-client/v1/share/index'
import { Users, Video } from 'lucide-react'

import { MeetingTimestampLink } from '#components/meetings/meeting-timestamp-link'
import { formatPlaybackTimestamp } from '#lib/format-playback-timestamp'

type MeetingShareSidebarProps = {
  meeting: MeetingShareDetail
  onSeek: (timestampSec: number) => void
}

function MeetingShareSidebar({ meeting, onSeek }: MeetingShareSidebarProps) {
  const highlights = meeting.highlights
    .filter((highlight) => highlight.endTimestampSec != null)
    .sort((left, right) => left.timestampSec - right.timestampSec)

  return (
    <aside className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Users className="text-muted-foreground size-3.5" />
          <h2 className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
            Attendees ({meeting.participants.length})
          </h2>
        </div>

        {meeting.participants.length === 0 ? (
          <p className="text-muted-foreground text-xs">
            No attendees recorded.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {meeting.participants.map((participant) => {
              const label = participant.name
              const initials = label.slice(0, 2).toUpperCase()

              return (
                <li
                  key={participant.id}
                  className="flex items-center gap-2.5 rounded-lg py-1"
                >
                  {participant.profilePicture ? (
                    <img
                      src={participant.profilePicture}
                      alt={label}
                      className="border-border size-7 rounded-full border object-cover"
                    />
                  ) : (
                    <span
                      className="bg-secondary text-secondary-foreground flex size-7 items-center justify-center rounded-full text-[11px] font-semibold select-none"
                      aria-hidden
                    >
                      {initials}
                    </span>
                  )}
                  <span className="text-foreground min-w-0 truncate text-xs font-medium">
                    {label}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {highlights.length > 0 ? (
        <section className="border-border/60 flex flex-col gap-3 border-t pt-5">
          <div className="flex items-center gap-2">
            <Video className="text-muted-foreground size-3.5" />
            <h2 className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
              Highlights ({highlights.length})
            </h2>
          </div>

          <ul className="flex flex-col gap-2">
            {highlights.map((highlight) => {
              const endSec = highlight.endTimestampSec ?? highlight.timestampSec
              const rangeLabel =
                endSec > highlight.timestampSec
                  ? `${formatPlaybackTimestamp(highlight.timestampSec)} – ${formatPlaybackTimestamp(endSec)}`
                  : formatPlaybackTimestamp(highlight.timestampSec)
              const label =
                highlight.note?.trim() ||
                `Highlight at ${formatPlaybackTimestamp(highlight.timestampSec)}`

              return (
                <li
                  key={highlight.id}
                  className="bg-muted/30 flex flex-col gap-1 rounded-lg px-2.5 py-2"
                >
                  <button
                    type="button"
                    className="text-foreground text-left text-xs font-medium hover:underline"
                    onClick={() => {
                      onSeek(highlight.timestampSec)
                    }}
                  >
                    {label}
                  </button>
                  <div className="flex items-center gap-2">
                    <MeetingTimestampLink
                      timestampSec={highlight.timestampSec}
                      onSeek={onSeek}
                      className="text-primary font-mono text-[11px] tabular-nums hover:underline"
                    />
                    <span className="text-muted-foreground text-[11px] tabular-nums">
                      ({rangeLabel})
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </aside>
  )
}

export { MeetingShareSidebar }
