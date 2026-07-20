import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { StaffDirectory } from '#/features/hub/StaffDirectory'

export const Route = createFileRoute('/_authenticated/hub/staff')({
  component: StaffPage,
})

function StaffPage() {
  return (
    <>
      <TopBar title="Staff" showBack />
      <StaffDirectory />
    </>
  )
}
