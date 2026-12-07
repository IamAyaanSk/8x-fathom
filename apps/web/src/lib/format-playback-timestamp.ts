function formatPlaybackTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`
  }

  return `${minutes}:${secs.toString().padStart(2, '0')}`
}

const _PLAYBACK_TIMESTAMP_PATTERN = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/

/** Reads `m:ss` or `h:mm:ss` back into seconds. Null for anything else. */
function parsePlaybackTimestamp(text: string): number | null {
  const match = _PLAYBACK_TIMESTAMP_PATTERN.exec(text.trim())
  if (!match) {
    return null
  }

  const [, hours = '0', minutes = '0', seconds = '0'] = match
  if (Number(seconds) >= 60) {
    return null
  }

  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)
}

export { formatPlaybackTimestamp, parsePlaybackTimestamp }
