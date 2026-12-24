/**
 * Time formatting for deadlines (DESIGN.md: write deadlines both ways, relative
 * and absolute with timezone). All inputs are unix seconds.
 */

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "2d 4h", "1h 40m", "12m", "45s"; "0s" once passed. */
export const formatDuration = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds))
  if (s === 0) return '0s'
  const days = Math.floor(s / DAY)
  const hours = Math.floor((s % DAY) / HOUR)
  const minutes = Math.floor((s % HOUR) / MINUTE)
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
  if (minutes > 0) return `${minutes}m`
  return `${s}s`
}

/** "3 days 12 hours" style for policy copy (challenge periods, court periods). */
export const formatDurationLong = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds))
  const parts: string[] = []
  const days = Math.floor(s / DAY)
  const hours = Math.floor((s % DAY) / HOUR)
  const minutes = Math.floor((s % HOUR) / MINUTE)
  if (days) parts.push(`${days} day${days === 1 ? '' : 's'}`)
  if (hours) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`)
  if (!days && minutes) parts.push(`${minutes} min`)
  // Under a minute: the seconds, so a short period never reads as zero.
  return parts.join(' ') || (s > 0 ? `${s} sec` : '0 min')
}

/** Seconds from `now` (default: the wall clock) to `deadline`; negative once passed. */
export const secondsUntil = (deadline: number, now?: number): number =>
  deadline - (now ?? Math.floor(Date.now() / 1000))

/** "2d 4h left" / "ended 3h ago". */
export const formatTimeLeft = (deadline: number, now?: number): string => {
  const delta = secondsUntil(deadline, now)
  return delta >= 0
    ? `${formatDuration(delta)} left`
    : `ended ${formatDuration(-delta)} ago`
}

/** "3h ago", "2d ago"; "just now" under a minute. */
export const formatAgo = (timestamp: number, now?: number): string => {
  const delta = (now ?? Math.floor(Date.now() / 1000)) - timestamp
  if (delta < MINUTE) return 'just now'
  return `${formatDuration(delta)} ago`
}

/**
 * How long ago in one unit, for a column read down: "just now", "12 min ago",
 * "3 hours ago", "29 days ago", "10 months ago", "2 years ago".
 */
export const formatAgoRough = (timestamp: number, now: number): string => {
  const delta = now - timestamp
  const ago = (count: number, unit: string) =>
    `${count} ${unit}${count === 1 ? '' : 's'} ago`
  if (delta < MINUTE) return 'just now'
  if (delta < HOUR) return `${Math.floor(delta / MINUTE)} min ago`
  if (delta < DAY) return ago(Math.floor(delta / HOUR), 'hour')
  const days = Math.floor(delta / DAY)
  if (days < 60) return ago(days, 'day')
  if (days < 365) return ago(Math.min(11, Math.floor(days / 30)), 'month')
  return ago(Math.floor(days / 365), 'year')
}

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  hourCycle: 'h23',
})

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** "22 Oct 2026" */
export const formatDate = (timestamp: number): string =>
  dateFormatter.format(new Date(timestamp * 1000))

/**
 * "22 Oct 2026, 08:30 UTC". The two halves are joined here: asked for both at
 * once, Safari writes "22 Oct 2026 at 08:30".
 */
export const formatAbsolute = (timestamp: number): string =>
  `${formatDate(timestamp)}, ${timeFormatter.format(new Date(timestamp * 1000))} UTC`

/** Share of a window elapsed, clamped to [0, 1]. */
export const windowProgress = (
  start: number,
  end: number,
  now?: number,
): number => {
  const current = now ?? Math.floor(Date.now() / 1000)
  if (end <= start) return 1
  return Math.min(1, Math.max(0, (current - start) / (end - start)))
}
