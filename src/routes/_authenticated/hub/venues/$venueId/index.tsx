import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { VenueDetailContent } from '#/features/hub/VenueDetailContent'

export const Route = createFileRoute('/_authenticated/hub/venues/$venueId/')({
  component: VenueDetailPage,
})

function VenueDetailPage() {
  const { venueId } = Route.useParams()

  return (
    <>
      <TopBar title="Venue" showBack />
      <VenueDetailContent venueId={venueId} />
    </>
  )
}
