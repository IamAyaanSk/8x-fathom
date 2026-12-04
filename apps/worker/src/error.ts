class UnrecoverableTranscriptArtifactError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnrecoverableTranscriptArtifactError'
  }
}

/** The message of a thrown value, for logs and `processingError`. */
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error'
}

export { getErrorMessage, UnrecoverableTranscriptArtifactError }
