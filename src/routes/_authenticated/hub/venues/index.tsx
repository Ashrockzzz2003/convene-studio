import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { VenueSearchList } from '#/features/hub/VenueSearchList'

type VenuesSearch = { q: string }

export const Route = createFileRoute('/_authenticated/hub/venues/')({
  validateSearch: (search: Record<string, unknown>): VenuesSearch => ({
    q: typeof search.q === 'string' ? search.q : '',
  }),
  component: VenuesListPage,
})

function VenuesListPage() {
  const { q } = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <>
      <TopBar title="Venues" showBack />
      <VenueSearchList query={q} onQueryChange={(value) => void navigate({ search: { q: value } })} />
    </>
  )
}
