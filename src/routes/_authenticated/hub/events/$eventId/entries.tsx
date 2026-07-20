import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { EventEntriesView } from '#/features/hub/EventEntriesView'

export const Route = createFileRoute('/_authenticated/hub/events/$eventId/entries')({
  component: EventEntriesPage,
})

function EventEntriesPage() {
  const { eventId } = Route.useParams()

  return (
    <>
      <TopBar title="Entries" showBack />
      <EventEntriesView eventId={eventId} />
    </>
  )
}
