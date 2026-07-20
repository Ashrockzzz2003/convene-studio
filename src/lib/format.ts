/** Shared date/time display helpers for feature components. */

export function formatDateTime(date: Date | undefined): string {
  if (!date) return 'Not scheduled'
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatDate(date: Date | undefined): string {
  if (!date) return '—'
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function formatRelative(date: Date | undefined): string {
  if (!date) return '—'
  const diffMs = date.getTime() - Date.now()
  const diffMinutes = Math.round(diffMs / 60_000)
  const abs = Math.abs(diffMinutes)

  if (abs < 1) return 'just now'
  if (abs < 60) return diffMinutes > 0 ? `in ${abs}m` : `${abs}m ago`

  const diffHours = Math.round(diffMinutes / 60)
  if (Math.abs(diffHours) < 24) return diffHours > 0 ? `in ${diffHours}h` : `${Math.abs(diffHours)}h ago`

  const diffDays = Math.round(diffHours / 24)
  return diffDays > 0 ? `in ${diffDays}d` : `${Math.abs(diffDays)}d ago`
}
