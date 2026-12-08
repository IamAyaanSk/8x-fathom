import { LandingScreenshot } from '#components/landing/landing-screenshot'

const EXAMPLE_QUESTIONS = [
  'What did we decide about the launch date?',
  'Which action items are still open for me?',
  'When did pricing come up last week?'
]

function LandingAsk() {
  return (
    <section id="ask-fathom" className="border-border/60 scroll-mt-16 border-t">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <h2 className="max-w-[16ch] text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Ask anything about your calls
          </h2>
          <p className="text-muted-foreground mt-5 leading-relaxed text-pretty">
            Ask Fathom reads the notes and transcripts of every call you have
            recorded. Each answer links to its source, so one click plays the
            moment it came from.
          </p>
          <ul className="border-border/60 mt-8 border-l">
            {EXAMPLE_QUESTIONS.map((question) => (
              <li key={question} className="py-1.5 pl-4">
                &ldquo;{question}&rdquo;
              </li>
            ))}
          </ul>
        </div>

        <LandingScreenshot
          name="askFathom"
          alt="Ask Fathom answering a question about a call, with the call linked as its source"
          className="lg:col-span-7"
        />
      </div>
    </section>
  )
}

export { LandingAsk }
