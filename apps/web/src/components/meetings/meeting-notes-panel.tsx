import type {
  MeetingSection,
  MeetingTimedNote
} from '@repo/shared-validations/meeting'
import { Button } from '@repo/ui-web/components/button'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@repo/ui-web/components/empty'
import { cn } from '@repo/ui-web/lib/utils'
import {
  Check,
  ChevronRight,
  CircleHelp,
  ListChecks,
  ListTree,
  Mail,
  Milestone,
  NotebookPen
} from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { MeetingActionItemList } from '#components/meetings/meeting-action-item-list'
import { MeetingTimestampLink } from '#components/meetings/meeting-timestamp-link'
import { formatPlaybackTimestamp } from '#lib/format-playback-timestamp'
import {
  buildFollowUpEmail,
  findSectionAt,
  hasMeetingNotes,
  MEETING_SECTION_TYPE_LABELS,
  type MeetingNotes
} from '#lib/meeting-notes'

type MeetingNotesPanelProps = {
  meeting: MeetingNotes & { title: string }
  /** Set to let the user tick action items off. Omit on the share page. */
  meetingId?: string
  currentTimeSec: number
  onSeek: (timestampSec: number) => void
}

function _NotesBlock({
  icon,
  title,
  count,
  children
}: {
  icon: ReactNode
  title: string
  count: number
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-muted-foreground flex items-center gap-2 text-[11px] font-semibold tracking-wider uppercase">
        {icon}
        <span>{title}</span>
        <span className="bg-muted text-muted-foreground rounded-full px-1.5 py-px text-[10px] tabular-nums">
          {count}
        </span>
      </h3>
      {children}
    </section>
  )
}

function _TimedNoteList({
  items,
  sections,
  marker,
  onSeek
}: {
  items: MeetingTimedNote[]
  sections: MeetingSection[]
  marker: ReactNode
  onSeek: (timestampSec: number) => void
}) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => {
        const section = findSectionAt(sections, item.timestampSec)

        return (
          <li key={item.id} className="flex items-start gap-3">
            <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
              {marker}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-foreground/90 text-sm leading-snug">
                {item.text}
              </p>
              <div className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-[11px]">
                <MeetingTimestampLink
                  timestampSec={item.timestampSec}
                  onSeek={onSeek}
                  className="text-primary shrink-0 font-mono tabular-nums hover:underline"
                />
                {section ? (
                  <>
                    <span aria-hidden>·</span>
                    <span className="truncate">{section.title}</span>
                  </>
                ) : null}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function _ChapterList({
  sections,
  currentTimeSec,
  onSeek
}: {
  sections: MeetingSection[]
  currentTimeSec: number
  onSeek: (timestampSec: number) => void
}) {
  const currentSection = findSectionAt(sections, currentTimeSec)

  return (
    <ol className="border-border/60 flex flex-col border-l">
      {sections.map((section) => {
        const isCurrent =
          section.id === currentSection?.id && currentTimeSec <= section.endSec

        return (
          <li
            key={section.id}
            aria-current={isCurrent ? 'step' : undefined}
            className={cn(
              '-ml-px border-l-2 border-transparent py-1 pl-4 transition-colors',
              isCurrent && 'border-primary bg-primary/5'
            )}
          >
            <details className="group">
              <summary className="flex cursor-pointer list-none items-start gap-3 py-1.5 [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  aria-hidden
                  className="text-muted-foreground mt-0.5 size-3.5 shrink-0 transition-transform group-open:rotate-90"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-foreground text-sm font-medium">
                      {section.title}
                    </span>
                    <span className="border-border text-muted-foreground rounded-full border px-1.5 py-px text-[10px]">
                      {MEETING_SECTION_TYPE_LABELS[section.type]}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {section.gist}
                  </p>
                </div>
                <button
                  type="button"
                  className="text-primary shrink-0 font-mono text-[11px] tabular-nums hover:underline"
                  aria-label={`Play from ${formatPlaybackTimestamp(section.startSec)}`}
                  onClick={(event) => {
                    event.preventDefault()
                    onSeek(section.startSec)
                  }}
                >
                  {formatPlaybackTimestamp(section.startSec)}
                </button>
              </summary>
              <p className="text-foreground/85 pt-1 pr-2 pb-2 pl-6.5 text-sm leading-relaxed">
                {section.summary}
              </p>
            </details>
          </li>
        )
      })}
    </ol>
  )
}

function MeetingNotesPanel({
  meeting,
  meetingId,
  currentTimeSec,
  onSeek
}: MeetingNotesPanelProps) {
  const [copied, setCopied] = useState(false)

  if (!hasMeetingNotes(meeting)) {
    return (
      <Empty className="min-h-0 md:min-h-0 md:p-10">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <NotebookPen />
          </EmptyMedia>
          <EmptyTitle className="text-base sm:text-lg">No notes yet</EmptyTitle>
          <EmptyDescription>
            Decisions, open questions, action items and chapters appear here
            once a call is processed.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  async function handleCopyFollowUp() {
    await navigator.clipboard.writeText(
      buildFollowUpEmail(meeting.title, meeting)
    )
    setCopied(true)
    window.setTimeout(() => {
      setCopied(false)
    }, 2000)
  }

  return (
    <div className="flex flex-col gap-10">
      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2.5 text-xs shadow-2xs"
          onClick={() => {
            void handleCopyFollowUp()
          }}
        >
          {copied ? (
            <Check aria-hidden className="text-primary size-3" />
          ) : (
            <Mail aria-hidden className="size-3" />
          )}
          <span>{copied ? 'Copied' : 'Copy follow-up email'}</span>
        </Button>
      </div>

      {meeting.decisions.length > 0 ? (
        <_NotesBlock
          icon={<Milestone aria-hidden className="size-3.5" />}
          title="Decisions"
          count={meeting.decisions.length}
        >
          <_TimedNoteList
            items={meeting.decisions}
            sections={meeting.sections}
            marker={<span className="bg-primary size-1.5 rounded-full" />}
            onSeek={onSeek}
          />
        </_NotesBlock>
      ) : null}

      {meeting.openQuestions.length > 0 ? (
        <_NotesBlock
          icon={<CircleHelp aria-hidden className="size-3.5" />}
          title="Open questions"
          count={meeting.openQuestions.length}
        >
          <_TimedNoteList
            items={meeting.openQuestions}
            sections={meeting.sections}
            marker={
              <span className="border-muted-foreground size-1.5 rounded-full border" />
            }
            onSeek={onSeek}
          />
        </_NotesBlock>
      ) : null}

      {meeting.actionItems.length > 0 ? (
        <_NotesBlock
          icon={<ListChecks aria-hidden className="size-3.5" />}
          title="Action items"
          count={meeting.actionItems.length}
        >
          <MeetingActionItemList
            items={meeting.actionItems}
            meetingId={meetingId}
            onSeek={onSeek}
          />
        </_NotesBlock>
      ) : null}

      {meeting.sections.length > 0 ? (
        <_NotesBlock
          icon={<ListTree aria-hidden className="size-3.5" />}
          title="Chapters"
          count={meeting.sections.length}
        >
          <_ChapterList
            sections={meeting.sections}
            currentTimeSec={currentTimeSec}
            onSeek={onSeek}
          />
        </_NotesBlock>
      ) : null}
    </div>
  )
}

export { MeetingNotesPanel }
