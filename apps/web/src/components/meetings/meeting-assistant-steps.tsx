import { Check, ChevronRight, CircleAlert, Loader2 } from 'lucide-react'

import type { MeetingAssistantStep } from '#lib/meeting-assistant-sources'

function StepText({ step }: { step: MeetingAssistantStep }) {
  return (
    <>
      <span className="shrink-0">{step.label}</span>
      {step.detail ? (
        <span className="text-foreground/70 min-w-0 truncate">
          {step.detail}
        </span>
      ) : null}
    </>
  )
}

/**
 * What the assistant looked at: the step in progress while it works, then a
 * collapsed list of every step.
 */
function MeetingAssistantSteps({ steps }: { steps: MeetingAssistantStep[] }) {
  const runningStep = steps.findLast((step) => step.status === 'running')

  if (runningStep) {
    return (
      <p
        role="status"
        className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs"
      >
        <Loader2 aria-hidden className="size-3 shrink-0 animate-spin" />
        <StepText step={runningStep} />
      </p>
    )
  }

  const failedCount = steps.filter((step) => step.status === 'error').length

  return (
    <details className="group text-xs">
      <summary className="text-muted-foreground hover:text-foreground flex w-fit cursor-pointer list-none items-center gap-1 transition-colors [&::-webkit-details-marker]:hidden">
        <span>
          {steps.length} {steps.length === 1 ? 'step' : 'steps'}
          {failedCount > 0 ? ` · ${failedCount} failed` : null}
        </span>
        <ChevronRight
          aria-hidden
          className="size-3 transition-transform group-open:rotate-90"
        />
      </summary>
      <ol className="border-border text-muted-foreground mt-2 ml-1 flex flex-col gap-1.5 border-l pl-3">
        {steps.map((step) => (
          <li key={step.id} className="flex min-w-0 items-center gap-1.5">
            {step.status === 'error' ? (
              <CircleAlert
                aria-label="Failed"
                className="text-destructive size-3 shrink-0"
              />
            ) : (
              <Check aria-hidden className="text-primary size-3 shrink-0" />
            )}
            <StepText step={step} />
          </li>
        ))}
      </ol>
    </details>
  )
}

export { MeetingAssistantSteps }
