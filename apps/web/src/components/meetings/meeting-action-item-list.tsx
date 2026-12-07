import { usePatchMeetingActionItemMutation } from '@repo/api-client/v1/meetings/hooks'
import type { MeetingActionItem } from '@repo/shared-validations/meeting'
import { Tooltip } from '@repo/ui-web/components/tooltip'
import { cn } from '@repo/ui-web/lib/utils'
import { Check } from 'lucide-react'

import { MeetingTimestampLink } from '#components/meetings/meeting-timestamp-link'
import { useIsDemoUser } from '#hooks/use-is-demo'

type MeetingActionItemListProps = {
  items: MeetingActionItem[]
  /** Set to let the user tick items off. Omit for a read-only list. */
  meetingId?: string
  onSeek: (timestampSec: number) => void
}

function _OwnerChip({ owner }: { owner: string }) {
  return (
    <span className="bg-secondary text-secondary-foreground inline-flex max-w-40 items-center gap-1.5 rounded-full py-0.5 pr-2 pl-0.5 text-[11px] font-medium">
      <span
        aria-hidden
        className="bg-background flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold"
      >
        {owner.slice(0, 1).toUpperCase()}
      </span>
      <span className="truncate">{owner}</span>
    </span>
  )
}

function MeetingActionItemList({
  items,
  meetingId,
  onSeek
}: MeetingActionItemListProps) {
  const isDemo = useIsDemoUser()
  const patchActionItem = usePatchMeetingActionItemMutation()

  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => {
        const boxClassName = cn(
          'border-border mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border transition-colors',
          item.completed && 'border-primary bg-primary text-primary-foreground'
        )
        const tick = item.completed ? (
          <Check aria-hidden className="size-3" strokeWidth={3} />
        ) : null
        const toggleLabel = item.completed
          ? 'Mark action item incomplete'
          : 'Mark action item complete'

        return (
          <li key={item.id} className="flex items-start gap-3">
            {meetingId == null ? (
              <span
                role="img"
                aria-label={item.completed ? 'Done' : 'Not done'}
                className={boxClassName}
              >
                {tick}
              </span>
            ) : (
              <Tooltip
                content={
                  isDemo
                    ? 'Action item updates are unavailable for the demo account. Sign in with Google for complete access.'
                    : toggleLabel
                }
              >
                <span className="inline-flex">
                  <button
                    type="button"
                    className={boxClassName}
                    aria-label={toggleLabel}
                    aria-pressed={item.completed}
                    disabled={isDemo || patchActionItem.isPending}
                    onClick={() => {
                      patchActionItem.mutate({
                        meetingId,
                        actionItemId: item.id,
                        completed: !item.completed
                      })
                    }}
                  >
                    {tick}
                  </button>
                </span>
              </Tooltip>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <p
                className={cn(
                  'text-foreground/90 text-sm leading-snug',
                  item.completed && 'text-muted-foreground line-through'
                )}
              >
                {item.text}
              </p>
              {item.owner != null || item.timestampSec != null ? (
                <div className="flex flex-wrap items-center gap-2">
                  {item.owner != null ? (
                    <_OwnerChip owner={item.owner} />
                  ) : null}
                  {item.timestampSec != null ? (
                    <MeetingTimestampLink
                      timestampSec={item.timestampSec}
                      onSeek={onSeek}
                      className="text-primary font-mono text-[11px] tabular-nums hover:underline"
                    />
                  ) : null}
                </div>
              ) : null}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export { MeetingActionItemList }
