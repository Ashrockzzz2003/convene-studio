import { Badge } from '@astryxdesign/core/Badge'

type StatusTone = 'blue' | 'green' | 'yellow' | 'red' | 'gray'

type StatusCapsuleProps = {
  label: string
  tone?: StatusTone
}

const toneToVariant: Record<
  StatusTone,
  'blue' | 'green' | 'yellow' | 'red' | 'neutral' | 'success' | 'warning' | 'error'
> = {
  blue: 'blue',
  green: 'green',
  yellow: 'yellow',
  red: 'red',
  gray: 'neutral',
}

export function StatusCapsule({ label, tone = 'gray' }: StatusCapsuleProps) {
  return <Badge label={label} variant={toneToVariant[tone]} />
}

export function toneForTransport(status: string): StatusTone {
  switch (status) {
    case 'NEW':
      return 'blue'
    case 'ALLOTTED':
      return 'yellow'
    case 'DONE':
      return 'green'
    case 'CANCELLED':
      return 'red'
    default:
      return 'gray'
  }
}

export function toneForPoster(status: string): StatusTone {
  switch (status) {
    case 'DRAFT':
      return 'gray'
    case 'IN_REVIEW':
      return 'yellow'
    case 'APPROVED':
      return 'green'
    case 'REJECTED':
    case 'CANCELLED':
      return 'red'
    default:
      return 'gray'
  }
}

export function toneForFinance(status: string): StatusTone {
  switch (status) {
    case 'pending':
    case 'pendingApproval':
    case 'draft':
      return 'yellow'
    case 'approved':
    case 'paid':
    case 'submitted':
      return 'green'
    case 'rejected':
    case 'cancelled':
      return 'red'
    default:
      return 'blue'
  }
}
