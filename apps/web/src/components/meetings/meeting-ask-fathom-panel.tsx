import { Bubble, BubbleContent } from '@repo/ui-web/components/bubble'
import { Button } from '@repo/ui-web/components/button'
import { Message, MessageContent } from '@repo/ui-web/components/message'
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport
} from '@repo/ui-web/components/message-scroller'
import { cn } from '@repo/ui-web/lib/utils'
import {
  ArrowUpRight,
  CheckSquare,
  ListTree,
  RotateCcw,
  SquarePen,
  Sparkles,
  Users
} from 'lucide-react'

import { AiDailyLimitNotice } from '#components/meetings/ai-daily-limit-notice'
import { MeetingAssistantComposer } from '#components/meetings/meeting-assistant-composer'
import {
  MeetingAssistantMessage,
  MeetingAssistantThinking
} from '#components/meetings/meeting-assistant-message'
import type { MeetingAssistantNavigation } from '#components/meetings/meeting-assistant-sources'
import { useAiDailyLimitReached } from '#hooks/use-ai-daily-limit-reached'
import { useIsDemoUser } from '#hooks/use-is-demo'
import { useMeetingAssistantChat } from '#hooks/use-meeting-assistant-chat'
import {
  isMeetingAssistantChatFull,
  type MeetingAssistantUIMessage
} from '#lib/meeting-assistant-api'
import { collectMeetingRefs } from '#lib/meeting-assistant-sources'

const _STARTER_QUESTIONS = [
  {
    icon: CheckSquare,
    title: 'Action items',
    question: 'What are action items across my recent meetings?'
  },
  {
    icon: ListTree,
    title: 'Key decisions',
    question: 'What major decisions were agreed upon across recent calls?'
  },
  {
    icon: Sparkles,
    title: 'Recent updates',
    question: 'Summarize the latest project progress and roadmap discussions.'
  },
  {
    icon: Users,
    title: 'Commitments',
    question: 'Who committed to deliverables or follow-ups this week?'
  }
] as const

type MeetingAskFathomPanelProps = MeetingAssistantNavigation & {
  disabledReason?: string
  className?: string
}

function _userMessageText(message: MeetingAssistantUIMessage) {
  return message.parts
    .flatMap((part) => (part.type === 'text' ? [part.text] : []))
    .join('')
}

function EmptyState({
  disabled,
  onAsk
}: {
  disabled: boolean
  onAsk: (question: string) => void
}) {
  return (
    <div className="flex flex-col items-center py-4">
      <span className="bg-primary/10 text-primary mb-3 flex size-10 items-center justify-center rounded-xl">
        <Sparkles aria-hidden className="size-5" />
      </span>
      <p className="text-foreground text-sm font-semibold">
        What would you like to know?
      </p>
      <p className="text-muted-foreground mt-1 max-w-64 text-center text-xs leading-5">
        Answers come from your processed calls, with links to the moments they
        draw on.
      </p>
      <div className="mt-6 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
        {_STARTER_QUESTIONS.map(({ icon: Icon, title, question }) => (
          <button
            key={question}
            type="button"
            disabled={disabled}
            onClick={() => {
              onAsk(question)
            }}
            className="border-border hover:bg-muted group flex flex-col gap-2 rounded-xl border p-3 text-left transition-colors disabled:opacity-50"
          >
            <span className="text-muted-foreground flex w-full items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider uppercase">
                <Icon aria-hidden className="size-3.5" />
                {title}
              </span>
              <ArrowUpRight
                aria-hidden
                className="size-3 opacity-0 transition-opacity group-hover:opacity-100"
              />
            </span>
            <span className="text-foreground/90 group-hover:text-foreground text-xs">
              {question}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function MeetingAskFathomPanel({
  disabledReason,
  className,
  playback,
  onNavigate
}: MeetingAskFathomPanelProps) {
  const isDemo = useIsDemoUser()
  const {
    error,
    messages,
    regenerate,
    sendMessage,
    startNewChat,
    status,
    stop
  } = useMeetingAssistantChat()
  const dailyLimit = useAiDailyLimitReached({ enabled: !disabledReason })

  if (disabledReason) {
    return (
      <div
        className={
          isDemo
            ? 'bg-demo/10 border-demo/30 text-demo-foreground flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm'
            : 'text-muted-foreground text-sm leading-relaxed'
        }
      >
        {isDemo ? (
          <span className="shrink-0 text-base leading-none">🧪</span>
        ) : null}
        {disabledReason}
      </div>
    )
  }

  const busy = status === 'submitted' || status === 'streaming'
  // Measured only between replies: the size is checked before the next send.
  const chatFull = !busy && isMeetingAssistantChatFull(messages)
  const limitReached = dailyLimit !== undefined
  const canSend = !chatFull && !limitReached
  const refs = collectMeetingRefs(messages)
  const lastMessage = messages.at(-1)

  function ask(text: string) {
    if (busy || !canSend) {
      return
    }
    void sendMessage({ text })
  }

  function regenerateLast() {
    void regenerate()
  }

  return (
    <div className={cn('flex min-h-[32rem] flex-col gap-3', className)}>
      {messages.length > 0 ? (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="text-muted-foreground hover:text-foreground"
            onClick={startNewChat}
          >
            <SquarePen aria-hidden />
            New chat
          </Button>
        </div>
      ) : null}

      <MessageScrollerProvider
        autoScroll
        defaultScrollPosition="end"
        scrollPreviousItemPeek={48}
      >
        <MessageScroller className="min-h-0 flex-1">
          <MessageScrollerViewport>
            <MessageScrollerContent aria-busy={busy} className="gap-6 px-1">
              {messages.length === 0 ? (
                <MessageScrollerItem className="my-auto">
                  <EmptyState disabled={busy || !canSend} onAsk={ask} />
                </MessageScrollerItem>
              ) : null}

              {messages.map((message) => (
                <MessageScrollerItem
                  key={message.id}
                  messageId={message.id}
                  scrollAnchor={message.role === 'user'}
                >
                  {message.role === 'user' ? (
                    <Message align="end">
                      <MessageContent>
                        <Bubble>
                          <BubbleContent className="whitespace-pre-wrap">
                            {_userMessageText(message)}
                          </BubbleContent>
                        </Bubble>
                      </MessageContent>
                    </Message>
                  ) : (
                    <MeetingAssistantMessage
                      message={message}
                      refs={refs}
                      isStreaming={busy && message === lastMessage}
                      onRegenerate={
                        message === lastMessage && !busy && !limitReached
                          ? regenerateLast
                          : undefined
                      }
                      playback={playback}
                      onNavigate={onNavigate}
                    />
                  )}
                </MessageScrollerItem>
              ))}

              {status === 'submitted' && lastMessage?.role === 'user' ? (
                <MessageScrollerItem messageId="assistant-thinking">
                  <MeetingAssistantThinking />
                </MessageScrollerItem>
              ) : null}

              {dailyLimit ? (
                <MessageScrollerItem messageId="assistant-daily-limit">
                  <AiDailyLimitNotice
                    limit={dailyLimit.limit}
                    resetsAt={dailyLimit.resetsAt}
                  />
                </MessageScrollerItem>
              ) : null}

              {chatFull && !limitReached ? (
                <MessageScrollerItem messageId="assistant-chat-full">
                  <div
                    role="status"
                    className="border-border bg-muted/50 flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5"
                  >
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      This chat is full. Start a new chat to keep asking.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={startNewChat}
                    >
                      <SquarePen aria-hidden />
                      New chat
                    </Button>
                  </div>
                </MessageScrollerItem>
              ) : null}

              {error && canSend ? (
                <MessageScrollerItem messageId="assistant-error">
                  <div
                    role="alert"
                    className="border-destructive/30 bg-destructive/5 flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5"
                  >
                    <p className="text-destructive text-xs leading-relaxed">
                      Fathom could not answer that. Check your connection and
                      try again.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={regenerateLast}
                    >
                      <RotateCcw aria-hidden />
                      Retry
                    </Button>
                  </div>
                </MessageScrollerItem>
              ) : null}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>

      <MeetingAssistantComposer
        busy={busy}
        disabled={!canSend}
        onSend={ask}
        onStop={() => {
          void stop()
        }}
      />
    </div>
  )
}

export { MeetingAskFathomPanel }
