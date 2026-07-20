import type { ReactNode } from 'react'
import { TextInput } from '@astryxdesign/core/TextInput'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { StatusCapsule, toneForPoster } from '#/components/ui/StatusCapsule'
import { EmptyState } from '#/components/ui/EmptyState'
import { FilterChipBar } from '#/components/ui/FilterChipBar'
import { PageStack } from '#/components/ui/PageStack'
import { usePosters } from '#/lib/query/hooks'

const STATUS_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'IN_REVIEW', label: 'In review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

type PosterListProps = {
  query: string
  onQueryChange: (value: string) => void
  status: string
  onStatusChange: (value: string) => void
  actions?: ReactNode
}

export function PosterList({
  query,
  onQueryChange,
  status,
  onStatusChange,
  actions,
}: PosterListProps) {
  const { data: posters = [] } = usePosters()
  const normalized = query.trim().toLowerCase()
  const filtered = posters.filter(
    (poster) =>
      (status === 'ALL' || poster.status === status) &&
      (normalized.length === 0 ||
        poster.title.toLowerCase().includes(normalized) ||
        poster.venue.name.toLowerCase().includes(normalized)),
  )

  return (
    <PageStack>
      <TextInput
        label="Search posters"
        isLabelHidden
        value={query}
        onChange={onQueryChange}
        placeholder="Search posters…"
        startIcon="search"
        hasClear
      />
      <FilterChipBar options={STATUS_FILTERS} value={status} onChange={onStatusChange} />
      {actions}
      {filtered.length === 0 ? (
        <EmptyState title="No posters found" />
      ) : (
        <InsetGroup>
          {filtered.map((poster) => (
            <InsetRow
              key={poster.id}
              to="/pr/$posterId"
              params={{ posterId: poster.id }}
              title={poster.title}
              subtitle={`${poster.venue.name} · v${poster.currentVersion}`}
              trailing={
                <StatusCapsule label={poster.status} tone={toneForPoster(poster.status)} />
              }
            />
          ))}
        </InsetGroup>
      )}
    </PageStack>
  )
}
