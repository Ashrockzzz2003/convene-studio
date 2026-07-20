import { EntityHeader, SectionHeader } from '#/components/ui/FilterChipBar'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { useVenueDetail } from '#/lib/query/hooks'
import { formatDateTime } from '#/lib/format'

type VenueDetailContentProps = {
  venueId: string
}

export function VenueDetailContent({ venueId }: VenueDetailContentProps) {
  const { data: detail, isLoading } = useVenueDetail(venueId)

  if (isLoading || !detail) {
    return <EmptyState title="Loading venue…" />
  }

  const { venue, events } = detail

  return (
    <>
      <EntityHeader title={venue.name} subtitle={venue.description} />
      <div className="convene-section">
        <InsetGroup>
          <InsetRow
            title="Staff assignments"
            subtitle={`${detail.staffAllotments.length} assigned`}
            to="/hub/venues/$venueId/staff-assignments"
            params={{ venueId }}
          />
          <InsetRow
            title="Status updates"
            subtitle={detail.statusUpdatesSummary}
            to="/status/$targetType/$targetId"
            params={{ targetType: 'venue', targetId: venueId }}
          />
          <InsetRow
            title="Notify"
            subtitle="Send an update to this venue's team"
            to="/notify/$scope/$targetId"
            params={{ scope: 'venue', targetId: venueId }}
          />
          <InsetRow
            title="Finance"
            subtitle={`${venue.financeItemCount} procurement items`}
          />
          <InsetRow
            title="Design"
            subtitle={`${venue.designItemCount} design assets`}
          />
        </InsetGroup>
      </div>
      <div className="convene-section">
        <SectionHeader title="Events at this venue" />
      </div>
      {events.length === 0 ? (
        <EmptyState title="No events scheduled" />
      ) : (
        <div className="convene-section" style={{ paddingTop: 0 }}>
          <InsetGroup>
            {events.map((event) => (
              <InsetRow
                key={event.id}
                to="/hub/events/$eventId"
                params={{ eventId: event.id }}
                title={event.name}
                subtitle={`${formatDateTime(event.startTime)} · ${event.statusSummary}`}
              />
            ))}
          </InsetGroup>
        </div>
      )}
    </>
  )
}
