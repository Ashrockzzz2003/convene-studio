import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { TopBar } from '#/components/shell/TopBar'
import { PullToRefresh } from '#/components/ui/PullToRefresh'
import { RefreshButton } from '#/components/ui/RefreshButton'
import { queryKeys } from '#/lib/query/keys'
import { PosterList } from '#/features/pr/PosterList'
import { PosterCreateSheet } from '#/features/pr/PosterCreateSheet'

type PrSearch = { q: string; status: string }

export const Route = createFileRoute('/_authenticated/pr/')({
  validateSearch: (search: Record<string, unknown>): PrSearch => ({
    q: typeof search.q === 'string' ? search.q : '',
    status: typeof search.status === 'string' ? search.status : 'ALL',
  }),
  component: PrPage,
})

function PrPage() {
  const { q, status } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [createOpen, setCreateOpen] = useState(false)

  return (
    <>
      <TopBar title="PR & Design" trailing={<RefreshButton queryKey={queryKeys.posters.all} />} />
      <PullToRefresh queryKeys={[queryKeys.posters.all]}>
        <PosterList
          query={q}
          onQueryChange={(value) => void navigate({ search: (prev) => ({ ...prev, q: value }) })}
          status={status}
          onStatusChange={(value) =>
            void navigate({ search: (prev) => ({ ...prev, status: value }) })
          }
          actions={
            <Button label="Request a poster" variant="primary" onClick={() => setCreateOpen(true)} style={{ width: '100%' }} />
          }
        />
      </PullToRefresh>
      <PosterCreateSheet open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  )
}
