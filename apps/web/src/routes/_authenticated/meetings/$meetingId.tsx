import { meetingDetailQueryOptions } from '@repo/api-client/v1/meetings/hooks'
import { meetingTimestampSecSchema } from '@repo/shared-validations/meeting'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/v4'

import { MeetingPlaybackPage } from '#components/pages/meeting-playback-page'

const _searchSchema = z.object({
  /** Seconds into the recording to open the player at. */
  t: meetingTimestampSecSchema.optional().catch(undefined)
})

export const Route = createFileRoute('/_authenticated/meetings/$meetingId')({
  validateSearch: _searchSchema,
  loader: async ({ context: { queryClient }, params: { meetingId } }) => {
    await queryClient
      .ensureQueryData(meetingDetailQueryOptions(meetingId))
      .catch(() => undefined)
  },
  component: MeetingPlaybackRoute
})

function MeetingPlaybackRoute() {
  const { meetingId } = Route.useParams()
  const { t } = Route.useSearch()
  return (
    <MeetingPlaybackPage
      key={meetingId}
      meetingId={meetingId}
      initialTimestampSec={t}
    />
  )
}
