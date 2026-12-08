// Moments from the recording in the hero screenshot, in order.
const MOMENTS = [
  { at: '0:16', title: 'Transcript', detail: 'Every word, with who said it' },
  { at: '0:40', title: 'Highlight', detail: 'Marked during the call' },
  { at: '0:47', title: 'Scratchpad note', detail: 'Pinned to the second' },
  { at: '5:31', title: 'Notes ready', detail: 'Summary and action items' }
]

const FIRST_DELAY_MS = 300
const STEP_DELAY_MS = 150

function LandingMeetingTimeline() {
  return (
    <ol
      aria-label="What 8x Fathom captured in this call"
      className="relative grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4"
    >
      <span
        aria-hidden
        className="bg-border absolute inset-x-0 top-1 hidden h-px sm:block"
      />
      {MOMENTS.map((moment, index) => (
        <li
          key={moment.at}
          className="animate-in fade-in slide-in-from-bottom-1 fill-mode-both relative duration-500 motion-reduce:animate-none"
          style={{
            animationDelay: `${FIRST_DELAY_MS + index * STEP_DELAY_MS}ms`
          }}
        >
          <span
            aria-hidden
            className="bg-primary ring-background block size-2.5 rounded-full ring-4"
          />
          <p className="text-primary mt-4 font-mono text-xs tabular-nums">
            {moment.at}
          </p>
          <p className="mt-1 text-sm font-medium">{moment.title}</p>
          <p className="text-muted-foreground text-sm">{moment.detail}</p>
        </li>
      ))}
    </ol>
  )
}

export { LandingMeetingTimeline }
