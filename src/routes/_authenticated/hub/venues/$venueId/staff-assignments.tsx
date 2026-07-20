import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { StaffAssignmentsView } from '#/features/hub/StaffAssignmentsView'

export const Route = createFileRoute('/_authenticated/hub/venues/$venueId/staff-assignments')({
  component: VenueStaffAssignmentsPage,
})

function VenueStaffAssignmentsPage() {
  const { venueId } = Route.useParams()

  return (
    <>
      <TopBar title="Staff Assignments" showBack />
      <StaffAssignmentsView target={{ kind: 'venue', id: venueId }} />
    </>
  )
}
