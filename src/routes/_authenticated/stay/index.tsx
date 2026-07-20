import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { TopBar } from '#/components/shell/TopBar'
import { PageStack } from '#/components/ui/PageStack'
import { PullToRefresh } from '#/components/ui/PullToRefresh'
import { RefreshButton } from '#/components/ui/RefreshButton'
import { queryKeys } from '#/lib/query/keys'
import { MyStayCard } from '#/features/stay/MyStayCard'
import { RequestStaySheet } from '#/features/stay/RequestStaySheet'
import { PoolList } from '#/features/stay/PoolList'

type StaySearch = { q: string; status: string }

export const Route = createFileRoute('/_authenticated/stay/')({
  validateSearch: (search: Record<string, unknown>): StaySearch => ({
    q: typeof search.q === 'string' ? search.q : '',
    status: typeof search.status === 'string' ? search.status : 'ALL',
  }),
  component: StayPage,
})

function StayPage() {
  const { q, status } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [requestOpen, setRequestOpen] = useState(false)

  return (
    <>
      <TopBar
        title="Stay"
        trailing={<RefreshButton queryKey={queryKeys.accommodation.all} />}
      />
      <PullToRefresh queryKeys={[queryKeys.accommodation.all]}>
        <PageStack>
          <MyStayCard />
          <Button
            label="Request accommodation"
            variant="primary"
            onClick={() => setRequestOpen(true)}
          />
          <PoolList
            query={q}
            onQueryChange={(value) => void navigate({ search: (prev) => ({ ...prev, q: value }) })}
            status={status}
            onStatusChange={(value) =>
              void navigate({ search: (prev) => ({ ...prev, status: value }) })
            }
          />
        </PageStack>
      </PullToRefresh>
      <RequestStaySheet open={requestOpen} onClose={() => setRequestOpen(false)} />
    </>
  )
}
