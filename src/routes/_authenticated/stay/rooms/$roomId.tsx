import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { RoomDetailContent } from '#/features/stay/RoomDetailContent'

type RoomSearch = { poolId: string }

export const Route = createFileRoute('/_authenticated/stay/rooms/$roomId')({
  validateSearch: (search: Record<string, unknown>): RoomSearch => ({
    poolId: typeof search.poolId === 'string' ? search.poolId : '',
  }),
  component: RoomDetailPage,
})

function RoomDetailPage() {
  const { roomId } = Route.useParams()
  const { poolId } = Route.useSearch()

  return (
    <>
      <TopBar title="Room" showBack />
      <RoomDetailContent roomId={roomId} poolId={poolId} />
    </>
  )
}
