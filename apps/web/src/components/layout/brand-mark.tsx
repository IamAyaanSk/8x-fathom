import { Waves } from 'lucide-react'

type BrandMarkProps = {
  tagline?: string
}

function BrandMark({ tagline }: BrandMarkProps) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="bg-primary/10 text-primary border-primary/20 flex size-8 shrink-0 items-center justify-center rounded-lg border">
        <Waves aria-hidden className="size-4.5" strokeWidth={2.5} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-bold tracking-wide">
          8X FATHOM
        </span>
        {tagline && (
          <span className="text-muted-foreground font-mono text-[10px] tracking-wider uppercase">
            {tagline}
          </span>
        )}
      </span>
    </span>
  )
}

export { BrandMark }
