type MeetingPlatform = {
  name: string
  kind: 'google_meet' | 'zoom' | 'teams' | 'generic'
}

function formatMeetingStartTime(iso: string): string {
  const date = new Date(iso)
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  }).format(date)
}

function formatMeetingEndTime(iso: string): string {
  const date = new Date(iso)
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  }).format(date)
}

function formatMeetingTimeRange(
  startTimeIso: string,
  endTimeIso: string
): string {
  const start = formatMeetingStartTime(startTimeIso)
  const end = formatMeetingEndTime(endTimeIso)
  return `${start} - ${end}`
}

function getGreeting(date: Date): string {
  const hour = date.getHours()
  if (hour < 12) {
    return 'Good morning'
  }
  if (hour < 17) {
    return 'Good afternoon'
  }
  return 'Good evening'
}

function getMeetingPlatform(url: string): MeetingPlatform {
  try {
    const host = new URL(url).hostname.toLowerCase()
    if (host.includes('meet.google.com') || host.includes('google.com')) {
      return { name: 'Google Meet', kind: 'google_meet' }
    }
    if (host.includes('zoom.us') || host.includes('zoom.com')) {
      return { name: 'Zoom', kind: 'zoom' }
    }
    if (
      host.includes('teams.microsoft.com') ||
      host.includes('teams.live.com')
    ) {
      return { name: 'Microsoft Teams', kind: 'teams' }
    }
  } catch {
    // fallback
  }
  return { name: 'Video Call', kind: 'generic' }
}

export type { MeetingPlatform }
export {
  formatMeetingEndTime,
  formatMeetingStartTime,
  formatMeetingTimeRange,
  getGreeting,
  getMeetingPlatform
}
