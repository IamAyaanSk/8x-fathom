import { Button } from '@repo/ui-web/components/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@repo/ui-web/components/sheet'
import { Tooltip } from '@repo/ui-web/components/tooltip'
import { cn } from '@repo/ui-web/lib/utils'
import { Sparkles } from 'lucide-react'
import type { ReactElement } from 'react'
import { useState } from 'react'

import { MeetingAskFathomPanel } from '#components/meetings/meeting-ask-fathom-panel'

type MeetingAskFathomSheetProps = {
  disabledReason?: string
  triggerClassName?: string
  trigger?: ReactElement
}

function MeetingAskFathomSheet({
  disabledReason,
  triggerClassName,
  trigger
}: MeetingAskFathomSheetProps) {
  const [open, setOpen] = useState(false)
  const [chatMounted, setChatMounted] = useState(false)
  const disabled = disabledReason != null

  const resolvedTrigger = trigger ?? (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={disabled}
      className={cn('shrink-0', triggerClassName)}
    >
      <Sparkles aria-hidden />
      Ask Fathom
    </Button>
  )

  if (disabled) {
    return (
      <Tooltip content={disabledReason}>
        <span className="inline-flex">{resolvedTrigger}</span>
      </Tooltip>
    )
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (nextOpen) {
          setChatMounted(true)
        }
      }}
    >
      <SheetTrigger render={resolvedTrigger} />
      <SheetContent side="right" className="flex h-dvh flex-col gap-0 p-0">
        <SheetHeader className="border-border border-b px-6 py-5">
          <SheetTitle>Ask Fathom</SheetTitle>
          <SheetDescription>
            Ask about any of your processed calls.
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 py-4">
          {chatMounted ? (
            <MeetingAskFathomPanel
              disabledReason={disabledReason}
              className="min-h-0 flex-1"
            />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}

export { MeetingAskFathomSheet }
