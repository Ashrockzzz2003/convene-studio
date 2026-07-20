import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { ProcurementDetailContent } from '#/features/finance/ProcurementDetailContent'

export const Route = createFileRoute('/_authenticated/finance/procurements/$id')({
  component: ProcurementDetailPage,
})

function ProcurementDetailPage() {
  const { id } = Route.useParams()

  return (
    <>
      <TopBar title="Procurement" showBack />
      <ProcurementDetailContent procurementId={id} />
    </>
  )
}
