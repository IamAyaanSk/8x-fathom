import { cn } from '@repo/ui-web/lib/utils'
import type { ComponentProps } from 'react'
import { type Components, type ExtraProps, Streamdown } from 'streamdown'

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

/** True when `href` points into this app, such as `/meetings/abc`. */
function _isSameOriginHref(href: string | undefined): boolean {
  if (!href) {
    return false
  }
  try {
    return (
      new URL(href, window.location.origin).origin === window.location.origin
    )
  } catch {
    return false
  }
}

/**
 * Images are never rendered: the markdown comes from AI output over meeting
 * content, and an image URL would leak data to its host on render (ADR 0024).
 */
function _SafeImage(_props: ComponentProps<'img'> & ExtraProps) {
  return null
}

/** Links render only within this app. Others show as plain text (ADR 0024). */
function _SafeLink({
  href,
  children,
  className
}: ComponentProps<'a'> & ExtraProps) {
  if (!_isSameOriginHref(href)) {
    return <span>{children}</span>
  }

  return (
    <a
      href={href}
      className={cn('text-primary underline underline-offset-2', className)}
    >
      {children}
    </a>
  )
}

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
      // Last, so a caller can never turn images or outside links back on.
      components={{ ...components, img: _SafeImage, a: _SafeLink }}
    >
      {children}
    </Streamdown>
  )
}

export { MeetingMarkdown }
