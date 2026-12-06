import { embeddingToPgVectorLiteral, generateEmbeddings } from '@repo/ai'
import { prisma } from '@repo/db'

import { getErrorMessage } from '#src/error'
import { extendMeetingProcessingLease } from '#src/utils'

/**
 * Embeds each stored section's summary and stores it on the section.
 * Returns the error message, or null on success or when already done.
 */
async function ingestMeetingSectionEmbeddings(
  meetingId: string
): Promise<string | null> {
  try {
    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId },
      select: {
        title: true,
        sectionEmbeddingsExtractedAt: true,
        sections: {
          orderBy: { sectionIndex: 'asc' },
          select: { id: true, title: true, summary: true }
        }
      }
    })

    if (!meeting || meeting.sectionEmbeddingsExtractedAt !== null) {
      return null
    }

    const { sections } = meeting
    if (sections.length === 0) {
      return 'Section embeddings: meeting has no sections'
    }

    await extendMeetingProcessingLease(meetingId)
    const { embeddings } = await generateEmbeddings(
      sections.map(
        (section) =>
          `Meeting: ${meeting.title}\nSection: ${section.title}\n${section.summary}`
      )
    )

    if (embeddings.length !== sections.length) {
      throw new Error('Embedding count does not match section count')
    }

    await prisma.$transaction(async (tx) => {
      // Set the marker first: a run that outlived its lease and races a
      // newer one matches no row here and writes nothing.
      const marked = await tx.meeting.updateMany({
        where: { id: meetingId, sectionEmbeddingsExtractedAt: null },
        data: { sectionEmbeddingsExtractedAt: new Date() }
      })

      if (marked.count === 0) {
        return
      }

      for (const [index, section] of sections.entries()) {
        const embedding = embeddings[index]
        if (!embedding) {
          throw new Error(`Missing embedding for section ${index}`)
        }

        await tx.$executeRaw`
          UPDATE "meeting_section"
          SET "embedding" = ${embeddingToPgVectorLiteral(embedding)}::vector
          WHERE "id" = ${section.id}
        `
      }
    })
    return null
  } catch (error) {
    console.error(`Section embeddings failed for ${meetingId}:`, error)
    return `Section embeddings: ${getErrorMessage(error)}`
  }
}

export { ingestMeetingSectionEmbeddings }
