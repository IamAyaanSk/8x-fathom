function _formatClockTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  }).format(new Date(iso))
}

function formatMeetingTimeRange(
  startTimeIso: string,
  endTimeIso: string
): string {
  return `${_formatClockTime(startTimeIso)} - ${_formatClockTime(endTimeIso)}`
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

export { formatMeetingTimeRange, getGreeting }
