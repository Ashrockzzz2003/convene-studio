import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { StatusTimeline } from '#/features/status/StatusTimeline'
import { AddStatusUpdateForm } from '#/features/status/AddStatusUpdateForm'
import type { StatusTarget } from '#/lib/services/types'

export const Route = createFileRoute('/_authenticated/status/$targetType/$targetId')({
  component: StatusPage,
})

function StatusPage() {
  const { targetType, targetId } = Route.useParams()
  const target = { kind: targetType, id: targetId } as StatusTarget

  return (
    <>
      <TopBar title="Status Updates" showBack />
      <div className="convene-page-pad convene-stack">
        <AddStatusUpdateForm target={target} />
        <StatusTimeline target={target} />
      </div>
    </>
  )
}
