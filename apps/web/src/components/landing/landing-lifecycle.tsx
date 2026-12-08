import { LandingScreenshot } from '#components/landing/landing-screenshot'

const PHASES = [
  {
    phase: 'Before the call',
    title: 'It reads your calendar',
    body: 'Connect Google Calendar once. Every Meet call on it gets a notetaker, with nothing to invite.',
    screenshot: 'upcomingCalls',
    alt: 'Upcoming calls in 8x Fathom, with the next meeting and its start time'
  },
  {
    phase: 'During the call',
    title: 'You mark what matters',
    body: 'Add a highlight or a note while people talk. Each one is pinned to the second it happened.',
    screenshot: 'liveCall',
    alt: 'A highlight and a scratchpad note, each with its timestamp'
  },
  {
    phase: 'After the call',
    title: 'The notes are waiting',
    body: 'A summary, action items and a full transcript. Click any line to play the recording from there.',
    screenshot: 'transcript',
    alt: 'A call transcript with speaker names and timestamps'
  }
] as const

function LandingLifecycle() {
  return (
    <section
      id="how-it-works"
      className="border-border/60 scroll-mt-16 border-t"
    >
      <div className="mx-auto w-full max-w-6xl px-5 py-24 sm:px-8 sm:py-32">
        <h2 className="max-w-[20ch] text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          From calendar invite to finished notes
        </h2>

        <ol className="mt-14 grid gap-12 md:grid-cols-3 md:gap-8">
          {PHASES.map((item) => (
            <li key={item.phase}>
              <LandingScreenshot name={item.screenshot} alt={item.alt} />
              <p className="text-primary mt-6 text-sm font-medium">
                {item.phase}
              </p>
              <h3 className="mt-1 text-lg font-semibold tracking-tight">
                {item.title}
              </h3>
              <p className="text-muted-foreground mt-2 leading-relaxed text-pretty">
                {item.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export { LandingLifecycle }
