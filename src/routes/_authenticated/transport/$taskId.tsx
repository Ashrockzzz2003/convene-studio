import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { TransportDetailContent } from '#/features/transport/TransportDetailContent'

export const Route = createFileRoute('/_authenticated/transport/$taskId')({
  component: TransportDetailPage,
})

function TransportDetailPage() {
  const { taskId } = Route.useParams()

  return (
    <>
      <TopBar title="Trip" showBack />
      <TransportDetailContent taskId={taskId} />
    </>
  )
}
