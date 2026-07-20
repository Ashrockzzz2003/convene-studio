import { EntityHeader } from '#/components/ui/FilterChipBar'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { useEventDetail } from '#/lib/query/hooks'
import { formatDateTime } from '#/lib/format'

type EventDetailContentProps = {
  eventId: string
}

export function EventDetailContent({ eventId }: EventDetailContentProps) {
  const { data, isLoading } = useEventDetail(eventId)

  if (isLoading || !data) {
    return <EmptyState title="Loading event…" />
  }

  const { event, venue } = data

  return (
    <>
      <EntityHeader
        title={event.name}
        subtitle={`${venue.name} · ${formatDateTime(event.startTime)}`}
      />
      <div className="convene-section">
        <InsetGroup>
          <InsetRow
            title="Entries"
            subtitle="Gate check-ins and ad-hoc entries"
            to="/hub/events/$eventId/entries"
            params={{ eventId }}
          />
          <InsetRow
            title="Staff assignments"
            subtitle="Team assigned to this event"
            to="/hub/events/$eventId/staff-assignments"
            params={{ eventId }}
          />
          <InsetRow
            title="Status updates"
            subtitle={event.statusSummary}
            to="/status/$targetType/$targetId"
            params={{ targetType: 'event', targetId: eventId }}
          />
          <InsetRow
            title="Notify"
            subtitle="Send an update about this event"
            to="/notify/$scope/$targetId"
            params={{ scope: 'event', targetId: eventId }}
          />
        </InsetGroup>
      </div>
      {event.description ? (
        <div className="convene-section" style={{ paddingTop: 0 }}>
          <p className="convene-muted" style={{ margin: 0 }}>
            {event.description}
          </p>
        </div>
      ) : null}
    </>
  )
}
