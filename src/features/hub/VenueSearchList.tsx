import { TextInput } from '@astryxdesign/core/TextInput'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { StatusCapsule } from '#/components/ui/StatusCapsule'
import { EmptyState } from '#/components/ui/EmptyState'
import { useVenues } from '#/lib/query/hooks'

type VenueSearchListProps = {
  query: string
  onQueryChange: (value: string) => void
}

export function VenueSearchList({ query, onQueryChange }: VenueSearchListProps) {
  const venues = useVenues()
  const normalized = query.trim().toLowerCase()
  const filtered = (venues.data ?? []).filter(
    (venue) =>
      normalized.length === 0 ||
      venue.name.toLowerCase().includes(normalized) ||
      (venue.description ?? '').toLowerCase().includes(normalized),
  )

  return (
    <div className="convene-page-pad convene-stack">
      <TextInput
        label="Search venues"
        isLabelHidden
        value={query}
        onChange={onQueryChange}
        placeholder="Search venues…"
        startIcon="search"
        hasClear
      />
      {filtered.length === 0 ? (
        <EmptyState title="No venues found" message="Try a different search term." />
      ) : (
        <InsetGroup>
          {filtered.map((venue) => (
            <InsetRow
              key={venue.id}
              to="/hub/venues/$venueId"
              params={{ venueId: venue.id }}
              title={venue.name}
              subtitle={venue.description ?? venue.venueType}
              trailing={venue.isHidden ? <StatusCapsule label="Hidden" tone="gray" /> : undefined}
            />
          ))}
        </InsetGroup>
      )}
    </div>
  )
}
