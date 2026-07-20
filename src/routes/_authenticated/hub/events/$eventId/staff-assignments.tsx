import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { StaffAssignmentsView } from '#/features/hub/StaffAssignmentsView'

export const Route = createFileRoute('/_authenticated/hub/events/$eventId/staff-assignments')({
  component: EventStaffAssignmentsPage,
})

function EventStaffAssignmentsPage() {
  const { eventId } = Route.useParams()

  return (
    <>
      <TopBar title="Staff Assignments" showBack />
      <StaffAssignmentsView target={{ kind: 'event', id: eventId }} />
    </>
  )
}
