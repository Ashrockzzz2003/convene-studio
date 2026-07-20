import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { useNotifyHistory } from '#/lib/query/hooks'
import type { NotificationScope } from '#/lib/services/types'
import { formatDateTime } from '#/lib/format'

type NotifyHistoryListProps = {
  scope: NotificationScope
}

export function NotifyHistoryList({ scope }: NotifyHistoryListProps) {
  const { data: records = [] } = useNotifyHistory(scope)

  if (records.length === 0) {
    return <EmptyState title="No notifications sent yet" />
  }

  return (
    <InsetGroup>
      {records.map((record) => (
        <InsetRow
          key={record.id}
          title={record.subject}
          subtitle={`${record.senderName} · ${formatDateTime(record.sentAt)}`}
        />
      ))}
    </InsetGroup>
  )
}
