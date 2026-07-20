import { IconButton } from '@astryxdesign/core/IconButton'
import { InsetGroup } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { StatusCapsule } from '#/components/ui/StatusCapsule'
import { useStatusMutations, useStatusUpdates } from '#/lib/query/hooks'
import type { StatusTarget, StatusUpdateCategory } from '#/lib/services/types'
import { formatDateTime } from '#/lib/format'

type StatusTimelineProps = {
  target: StatusTarget
}

const CATEGORY_TONE: Record<StatusUpdateCategory, 'blue' | 'yellow' | 'red' | 'gray'> = {
  INFO: 'blue',
  WARNING: 'yellow',
  BLOCKER: 'red',
  GENERAL: 'gray',
}

export function StatusTimeline({ target }: StatusTimelineProps) {
  const { data: entries = [] } = useStatusUpdates(target)
  const { remove } = useStatusMutations(target)

  if (entries.length === 0) {
    return <EmptyState title="No status updates yet" />
  }

  return (
    <InsetGroup>
      {entries.map((entry) => (
        <div key={entry.id} className="convene-row" style={{ cursor: 'default', alignItems: 'flex-start' }}>
          <div className="convene-row__body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <StatusCapsule label={entry.category} tone={CATEGORY_TONE[entry.category]} />
              {entry.source === 'AI_GENERATED' ? <StatusCapsule label="AI" tone="gray" /> : null}
            </div>
            <p className="convene-row__title" style={{ fontWeight: 400 }}>
              {entry.message}
            </p>
            <p className="convene-row__subtitle">
              {entry.authorName ?? 'System'} · {formatDateTime(entry.createdAt)}
            </p>
          </div>
          {entry.source === 'MANUAL' ? (
            <IconButton
              label="Delete update"
              icon={<span aria-hidden>✕</span>}
              variant="ghost"
              size="sm"
              clickAction={() => remove.mutateAsync(entry.id).then(() => undefined)}
            />
          ) : null}
        </div>
      ))}
    </InsetGroup>
  )
}
