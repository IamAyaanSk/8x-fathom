import { Button } from '@repo/ui-web/components/button'
import { Textarea } from '@repo/ui-web/components/textarea'
import { cn } from '@repo/ui-web/lib/utils'
import { ArrowUp, Square } from 'lucide-react'
import { useState } from 'react'

const _MAX_MESSAGE_LENGTH = 300
/** Show the character count once this much of the limit is used. */
const _COUNTER_THRESHOLD = 0.8

type MeetingAssistantComposerProps = {
  /** True while a reply is on its way: sending waits, typing does not. */
  busy: boolean
  /** True when no more messages can be sent, e.g. the chat is full. */
  disabled?: boolean
  onSend: (text: string) => void
  onStop: () => void
}

function MeetingAssistantComposer({
  busy,
  disabled = false,
  onSend,
  onStop
}: MeetingAssistantComposerProps) {
  const [input, setInput] = useState('')
  const message = input.trim()
  const showCounter = input.length >= _MAX_MESSAGE_LENGTH * _COUNTER_THRESHOLD

  function submit() {
    if (!message || busy || disabled) {
      return
    }
    onSend(message)
    setInput('')
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      className="border-border bg-card focus-within:border-ring focus-within:ring-ring/30 flex flex-col gap-1 rounded-2xl border p-2 shadow-xs transition-shadow focus-within:ring-3"
    >
      <Textarea
        value={input}
        onChange={(event) => {
          setInput(event.target.value.slice(0, _MAX_MESSAGE_LENGTH))
        }}
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault()
            submit()
          }
        }}
        rows={1}
        disabled={disabled}
        maxLength={_MAX_MESSAGE_LENGTH}
        placeholder="Ask about your meetings…"
        aria-label="Message Ask Fathom"
        className="max-h-40 min-h-10 rounded-none border-0 bg-transparent px-2 py-1.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      <div className="flex items-center justify-between gap-2 pl-2">
        <span
          aria-live="polite"
          className={cn(
            'text-muted-foreground text-[11px]',
            input.length >= _MAX_MESSAGE_LENGTH && 'text-destructive'
          )}
        >
          {showCounter ? (
            `${input.length}/${_MAX_MESSAGE_LENGTH}`
          ) : (
            <span className="hidden sm:inline">
              Enter to send · Shift+Enter for a new line
            </span>
          )}
        </span>
        {busy ? (
          <Button
            type="button"
            size="icon-sm"
            aria-label="Stop generating"
            onClick={onStop}
          >
            <Square aria-hidden className="size-3 fill-current" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon-sm"
            disabled={!message || disabled}
            aria-label="Send message"
          >
            <ArrowUp aria-hidden className="size-4" />
          </Button>
        )}
      </div>
    </form>
  )
}

export { MeetingAssistantComposer }
