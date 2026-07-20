import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { StatusCapsule, toneForTransport } from '#/components/ui/StatusCapsule'
import { useTransportTasks } from '#/lib/query/hooks'
import { formatDateTime } from '#/lib/format'

type TransportListProps = {
  status: string
}

export function TransportList({ status }: TransportListProps) {
  const { data: tasks = [], isLoading } = useTransportTasks()
  const filtered = tasks.filter((task) => status === 'ALL' || task.transportStatus === status)

  if (isLoading) {
    return <EmptyState title="Loading trips…" />
  }

  if (filtered.length === 0) {
    return <EmptyState title="No cab requests" message="Nothing to show for this filter." />
  }

  return (
    <InsetGroup>
      {filtered.map((task) => (
        <InsetRow
          key={task.id}
          to="/transport/$taskId"
          params={{ taskId: task.id }}
          title={task.title}
          subtitle={formatDateTime(task.startTime)}
          trailing={
            <StatusCapsule
              label={task.transportStatus}
              tone={toneForTransport(task.transportStatus)}
            />
          }
        />
      ))}
    </InsetGroup>
  )
}
