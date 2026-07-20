import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { PoolRoomsView } from '#/features/stay/PoolRoomsView'

export const Route = createFileRoute('/_authenticated/stay/pools/$poolId')({
  component: PoolDetailPage,
})

function PoolDetailPage() {
  const { poolId } = Route.useParams()

  return (
    <>
      <TopBar title="Accommodation Pool" showBack />
      <PoolRoomsView poolId={poolId} />
    </>
  )
}
