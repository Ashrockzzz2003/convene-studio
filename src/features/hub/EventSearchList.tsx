import { TextInput } from '@astryxdesign/core/TextInput'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { useUpcomingEvents } from '#/lib/query/hooks'
import { formatDateTime } from '#/lib/format'

type EventSearchListProps = {
  query: string
  onQueryChange: (value: string) => void
}

export function EventSearchList({ query, onQueryChange }: EventSearchListProps) {
  const events = useUpcomingEvents()
  const normalized = query.trim().toLowerCase()
  const filtered = (events.data ?? []).filter(
    ({ event, venueName }) =>
      normalized.length === 0 ||
      event.name.toLowerCase().includes(normalized) ||
      venueName.toLowerCase().includes(normalized),
  )

  return (
    <div className="convene-page-pad convene-stack">
      <TextInput
        label="Search events"
        isLabelHidden
        value={query}
        onChange={onQueryChange}
        placeholder="Search events…"
        startIcon="search"
        hasClear
      />
      {filtered.length === 0 ? (
        <EmptyState title="No events found" message="Try a different search term." />
      ) : (
        <InsetGroup>
          {filtered.map(({ event, venueName }) => (
            <InsetRow
              key={event.id}
              to="/hub/events/$eventId"
              params={{ eventId: event.id }}
              title={event.name}
              subtitle={`${venueName} · ${formatDateTime(event.startTime)}`}
            />
          ))}
        </InsetGroup>
      )}
    </div>
  )
}
