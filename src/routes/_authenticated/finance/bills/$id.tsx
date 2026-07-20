import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { BillDetailContent } from '#/features/finance/BillDetailContent'

export const Route = createFileRoute('/_authenticated/finance/bills/$id')({
  component: BillDetailPage,
})

function BillDetailPage() {
  const { id } = Route.useParams()

  return (
    <>
      <TopBar title="Bill" showBack />
      <BillDetailContent billId={id} />
    </>
  )
}
