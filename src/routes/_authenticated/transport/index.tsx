import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { TopBar } from '#/components/shell/TopBar'
import { FilterChipBar } from '#/components/ui/FilterChipBar'
import { PageStack, PageToolbar } from '#/components/ui/PageStack'
import { PullToRefresh } from '#/components/ui/PullToRefresh'
import { RefreshButton } from '#/components/ui/RefreshButton'
import { queryKeys } from '#/lib/query/keys'
import { TransportList } from '#/features/transport/TransportList'
import { BookCabSheet } from '#/features/transport/BookCabSheet'
import { CreateAndAllotSheet } from '#/features/transport/CreateAndAllotSheet'

const STATUS_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'NEW', label: 'New' },
  { value: 'ALLOTTED', label: 'Allotted' },
  { value: 'DONE', label: 'Done' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

type TransportSearch = { status: string }

export const Route = createFileRoute('/_authenticated/transport/')({
  validateSearch: (search: Record<string, unknown>): TransportSearch => ({
    status: typeof search.status === 'string' ? search.status : 'ALL',
  }),
  component: TransportPage,
})

function TransportPage() {
  const { status } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [bookOpen, setBookOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)

  return (
    <>
      <TopBar
        title="Transport"
        trailing={<RefreshButton queryKey={queryKeys.transport.all} />}
      />
      <PullToRefresh queryKeys={[queryKeys.transport.all]}>
        <PageStack>
          <FilterChipBar
            options={STATUS_FILTERS}
            value={status}
            onChange={(value) => void navigate({ search: { status: value } })}
          />
          <PageToolbar>
            <Button label="Book cab" variant="secondary" onClick={() => setBookOpen(true)} />
            <Button label="Create & allot" variant="primary" onClick={() => setCreateOpen(true)} />
          </PageToolbar>
          <TransportList status={status} />
        </PageStack>
      </PullToRefresh>
      <BookCabSheet open={bookOpen} onClose={() => setBookOpen(false)} />
      <CreateAndAllotSheet open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  )
}
