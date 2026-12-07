import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@repo/ui-web/components/sheet'
import { Tooltip } from '@repo/ui-web/components/tooltip'
import type { ReactElement } from 'react'
import { useState } from 'react'

import { MeetingAskFathomPanel } from '#components/meetings/meeting-ask-fathom-panel'

type MeetingAskFathomSheetProps = {
  disabledReason?: string
  trigger: ReactElement
}

function MeetingAskFathomSheet({
  disabledReason,
  trigger
}: MeetingAskFathomSheetProps) {
  const [open, setOpen] = useState(false)
  const [chatMounted, setChatMounted] = useState(false)

  if (disabledReason != null) {
    return (
      <Tooltip content={disabledReason}>
        <span className="inline-flex">{trigger}</span>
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
      <SheetTrigger render={trigger} />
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
              className="min-h-0 flex-1"
              onNavigate={() => {
                setOpen(false)
              }}
            />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}

export { MeetingAskFathomSheet }
