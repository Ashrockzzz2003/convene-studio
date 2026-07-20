import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { EventDetailContent } from '#/features/hub/EventDetailContent'

export const Route = createFileRoute('/_authenticated/hub/events/$eventId/')({
  component: EventDetailPage,
})

function EventDetailPage() {
  const { eventId } = Route.useParams()

  return (
    <>
      <TopBar title="Event" showBack />
      <EventDetailContent eventId={eventId} />
    </>
  )
}
