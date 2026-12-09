import type { AiUsage } from '@repo/api-contract/v1/meeting/ai-usage'

const _CONTACT_URL = 'https://ayaan.dev'

function _formatResetTime(resetsAt: string) {
  return new Date(resetsAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit'
  })
}

type AiDailyLimitNoticeProps = Pick<AiUsage, 'limit' | 'resetsAt'>

function AiDailyLimitNotice({ limit, resetsAt }: AiDailyLimitNoticeProps) {
  return (
    <div
      role="status"
      className="border-border bg-muted/50 flex flex-col gap-1 rounded-xl border px-3 py-2.5"
    >
      <p className="text-foreground text-xs leading-relaxed font-medium">
        You have used all {limit} Fathom AI requests for today.
      </p>
      <p className="text-muted-foreground text-xs leading-relaxed">
        Ask Fathom messages and summary recreations share this limit. Contact{' '}
        <a
          href={_CONTACT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-foreground underline underline-offset-4"
        >
          ayaan.dev
        </a>{' '}
        for more. It resets at {_formatResetTime(resetsAt)}.
      </p>
    </div>
  )
}

export { AiDailyLimitNotice }
