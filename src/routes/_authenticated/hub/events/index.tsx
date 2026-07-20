import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { EventSearchList } from '#/features/hub/EventSearchList'

type EventsSearch = { q: string }

export const Route = createFileRoute('/_authenticated/hub/events/')({
  validateSearch: (search: Record<string, unknown>): EventsSearch => ({
    q: typeof search.q === 'string' ? search.q : '',
  }),
  component: EventsListPage,
})

function EventsListPage() {
  const { q } = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <>
      <TopBar title="Events" showBack />
      <EventSearchList query={q} onQueryChange={(value) => void navigate({ search: { q: value } })} />
    </>
  )
}
