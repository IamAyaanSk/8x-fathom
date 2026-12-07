import { cn } from '@repo/ui-web/lib/utils'
import { type Components, Streamdown } from 'streamdown'

type MeetingMarkdownProps = {
  children: string
  /** True while the text is still streaming in. */
  isAnimating?: boolean
  components?: Components
  className?: string
}

/** Compact prose sizing for Streamdown's built-in elements. */
const _PROSE_CLASSES = [
  'text-foreground/90 space-y-3 text-sm leading-relaxed',
  '[&_h1]:mt-5 [&_h1]:text-base [&_h2]:mt-5 [&_h2]:text-base [&_h3]:mt-4 [&_h3]:text-sm',
  '[&_ol]:list-outside [&_ol]:ps-5 [&_ul]:list-outside [&_ul]:ps-5 [&_li]:my-1',
  '[&_blockquote]:border-border [&_blockquote]:text-muted-foreground [&_blockquote]:border-l-2 [&_blockquote]:ps-3 [&_blockquote]:not-italic'
].join(' ')

/** Markdown from the pipeline or the assistant, safe to render mid-stream. */
function MeetingMarkdown({
  children,
  isAnimating = false,
  components,
  className
}: MeetingMarkdownProps) {
  return (
    <Streamdown
      className={cn(_PROSE_CLASSES, className)}
      isAnimating={isAnimating}
      controls={false}
      components={components}
    >
      {children}
    </Streamdown>
  )
}

export { MeetingMarkdown }
