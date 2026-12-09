import { LandingScreenshot } from '#components/landing/landing-screenshot'

const SUMMARY_PARTS = [
  {
    title: 'Key takeaways',
    body: 'The decisions and open questions from the call, in a few lines you can read before the next one.'
  },
  {
    title: 'Action items',
    body: 'Who owes what, each tied to the moment it was said, so you can replay the exact request.'
  },
  {
    title: 'Your highlights and notes',
    body: 'Everything you marked during the call sits beside the recording, timestamped and saved.'
  }
] as const

function LandingSummary() {
  return (
    <section
      id="meeting-notes"
      className="border-border/60 scroll-mt-16 border-t"
    >
      <div className="mx-auto w-full max-w-6xl px-5 py-24 sm:px-8 sm:py-32">
        <h2 className="max-w-[20ch] text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Every call ends with notes you can act on
        </h2>
        <p className="text-muted-foreground mt-5 max-w-2xl leading-relaxed text-pretty">
          Open a recorded call and the summary is already next to the video.
          Read it in a minute, or jump to any part of the recording from it.
        </p>

        <LandingScreenshot
          name="meetingSummary"
          alt="A recorded call in 8x Fathom: the AI summary with key takeaways and action items beside the video, highlights and scratchpad notes"
          className="mt-14"
        />

        <ul className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {SUMMARY_PARTS.map((part) => (
            <li key={part.title} className="border-border/60 border-l pl-4">
              <h3 className="text-lg font-semibold tracking-tight">
                {part.title}
              </h3>
              <p className="text-muted-foreground mt-2 leading-relaxed text-pretty">
                {part.body}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export { LandingSummary }
