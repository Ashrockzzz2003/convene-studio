import { TextInput } from '@astryxdesign/core/TextInput'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { StatusCapsule } from '#/components/ui/StatusCapsule'
import { EmptyState } from '#/components/ui/EmptyState'
import { FilterChipBar } from '#/components/ui/FilterChipBar'
import { PageStack } from '#/components/ui/PageStack'
import { usePools } from '#/lib/query/hooks'
import type { AccommodationPoolStatus } from '#/lib/services/types'

const STATUS_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'Ready', label: 'Ready' },
  { value: 'Filling fast', label: 'Filling fast' },
  { value: 'Full', label: 'Full' },
  { value: 'Needs attention', label: 'Needs attention' },
]

function toneFor(status: AccommodationPoolStatus) {
  switch (status) {
    case 'Ready':
      return 'green' as const
    case 'Filling fast':
      return 'yellow' as const
    case 'Full':
      return 'red' as const
    default:
      return 'gray' as const
  }
}

type PoolListProps = {
  query: string
  onQueryChange: (value: string) => void
  status: string
  onStatusChange: (value: string) => void
}

export function PoolList({ query, onQueryChange, status, onStatusChange }: PoolListProps) {
  const { data: pools = [] } = usePools()
  const normalized = query.trim().toLowerCase()
  const filtered = pools.filter(
    (pool) =>
      (status === 'ALL' || pool.status === status) &&
      (normalized.length === 0 ||
        pool.name.toLowerCase().includes(normalized) ||
        pool.location.toLowerCase().includes(normalized)),
  )

  return (
    <PageStack gap={3}>
      <TextInput
        label="Search pools"
        isLabelHidden
        value={query}
        onChange={onQueryChange}
        placeholder="Search accommodation pools…"
        startIcon="search"
        hasClear
      />
      <FilterChipBar options={STATUS_FILTERS} value={status} onChange={onStatusChange} />
      {filtered.length === 0 ? (
        <EmptyState title="No pools found" />
      ) : (
        <InsetGroup>
          {filtered.map((pool) => (
            <InsetRow
              key={pool.id}
              to="/stay/pools/$poolId"
              params={{ poolId: pool.id }}
              title={pool.name}
              subtitle={pool.location}
              trailing={<StatusCapsule label={pool.status} tone={toneFor(pool.status)} />}
            />
          ))}
        </InsetGroup>
      )}
    </PageStack>
  )
}
