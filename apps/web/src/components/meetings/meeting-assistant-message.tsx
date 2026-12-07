import { Button } from '@repo/ui-web/components/button'
import { Tooltip } from '@repo/ui-web/components/tooltip'
import { Check, Copy, RotateCcw, Sparkles } from 'lucide-react'
import { type ComponentProps, createContext, use, useState } from 'react'
import type { Components, ExtraProps } from 'streamdown'

import {
  MeetingAssistantMomentLink,
  type MeetingAssistantNavigation,
  MeetingAssistantSources
} from '#components/meetings/meeting-assistant-sources'
import { MeetingAssistantSteps } from '#components/meetings/meeting-assistant-steps'
import { MeetingMarkdown } from '#components/meetings/meeting-markdown'
import { parsePlaybackTimestamp } from '#lib/format-playback-timestamp'
import type { MeetingAssistantUIMessage } from '#lib/meeting-assistant-api'
import {
  collectAssistantSources,
  describeAssistantStep,
  getAssistantToolParts,
  type MeetingAssistantMeetingRefs
} from '#lib/meeting-assistant-sources'

type _MomentTarget = MeetingAssistantNavigation & {
  /** The meeting a bare `m:ss` in the answer refers to, if only one. */
  meetingId: string | null
}

const _MomentTargetContext = createContext<_MomentTarget>({ meetingId: null })

/** Turns the `m:ss` playback hints the assistant writes into moment links. */
function InlineCode({ children }: ComponentProps<'code'> & ExtraProps) {
  const target = use(_MomentTargetContext)
  const timestampSec =
    typeof children === 'string' ? parsePlaybackTimestamp(children) : null

  if (timestampSec != null && target.meetingId != null) {
    return (
      <MeetingAssistantMomentLink
        meetingId={target.meetingId}
        timestampSec={timestampSec}
        playback={target.playback}
        onNavigate={target.onNavigate}
      />
    )
  }

  return (
    <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-[0.85em]">
      {children}
    </code>
  )
}

const _MARKDOWN_COMPONENTS: Components = { inlineCode: InlineCode }

function AssistantAvatar() {
  return (
    <span
      aria-hidden
      className="bg-primary/10 text-primary flex size-7 shrink-0 items-center justify-center rounded-full"
    >
      <Sparkles className="size-3.5" />
    </span>
  )
}

/** Shown after a question is sent, until the reply starts. */
function MeetingAssistantThinking() {
  return (
    <div className="flex gap-3">
      <AssistantAvatar />
      <p
        role="status"
        className="text-muted-foreground animate-pulse pt-1.5 text-xs"
      >
        Thinking…
      </p>
    </div>
  )
}

type MeetingAssistantMessageProps = MeetingAssistantNavigation & {
  message: MeetingAssistantUIMessage
  refs: MeetingAssistantMeetingRefs
  isStreaming: boolean
  /** Set on the latest reply to offer regenerating it. */
  onRegenerate?: () => void
}

function MeetingAssistantMessage({
  message,
  refs,
  isStreaming,
  onRegenerate,
  playback,
  onNavigate
}: MeetingAssistantMessageProps) {
  const [copied, setCopied] = useState(false)
  const toolParts = getAssistantToolParts(message)
  const steps = toolParts.map((part) => describeAssistantStep(part, refs))
  const sources = collectAssistantSources(toolParts, refs)
  const soleSource = sources.length === 1 ? sources[0] : undefined
  const text = message.parts
    .flatMap((part) => (part.type === 'text' ? [part.text] : []))
    .join('\n\n')
    .trim()
  const isWorking = steps.some((step) => step.status === 'running')

  async function handleCopy() {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    window.setTimeout(() => {
      setCopied(false)
    }, 2000)
  }

  return (
    <div className="flex gap-3">
      <AssistantAvatar />
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1">
        {steps.length > 0 ? <MeetingAssistantSteps steps={steps} /> : null}

        {text ? (
          <_MomentTargetContext
            value={{
              meetingId: soleSource?.meetingId ?? null,
              playback,
              onNavigate
            }}
          >
            <MeetingMarkdown
              isAnimating={isStreaming}
              components={_MARKDOWN_COMPONENTS}
            >
              {text}
            </MeetingMarkdown>
          </_MomentTargetContext>
        ) : null}

        {!text && isStreaming && !isWorking ? (
          <p
            role="status"
            className="text-muted-foreground animate-pulse text-xs"
          >
            Thinking…
          </p>
        ) : null}

        {!isStreaming && sources.length > 0 ? (
          <MeetingAssistantSources
            sources={sources}
            playback={playback}
            onNavigate={onNavigate}
          />
        ) : null}

        {!isStreaming && text ? (
          <div className="text-muted-foreground -ml-1.5 flex items-center gap-0.5">
            <Tooltip content={copied ? 'Copied' : 'Copy answer'}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Copy answer"
                onClick={() => {
                  void handleCopy()
                }}
              >
                {copied ? <Check className="text-primary" /> : <Copy />}
              </Button>
            </Tooltip>
            {onRegenerate ? (
              <Tooltip content="Regenerate">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Regenerate answer"
                  onClick={onRegenerate}
                >
                  <RotateCcw />
                </Button>
              </Tooltip>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export { MeetingAssistantMessage, MeetingAssistantThinking }
