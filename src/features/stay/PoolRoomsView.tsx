import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { usePool } from '#/lib/query/hooks'
import { RoomFormSheet } from '#/features/stay/RoomFormSheet'

type PoolRoomsViewProps = {
  poolId: string
}

export function PoolRoomsView({ poolId }: PoolRoomsViewProps) {
  const { data: pool, isLoading } = usePool(poolId)
  const [sheetOpen, setSheetOpen] = useState(false)

  if (isLoading || !pool) {
    return <EmptyState title="Loading pool…" />
  }

  return (
    <div className="convene-page-pad convene-stack">
      <div className="convene-card convene-card--elevated">
        <p style={{ margin: '0 0 4px', fontWeight: 600 }}>{pool.name}</p>
        <p className="convene-muted" style={{ margin: 0 }}>
          {pool.location}
        </p>
        <p className="convene-muted" style={{ margin: '8px 0 0', fontSize: 12 }}>
          {pool.latestStatus}
        </p>
      </div>
      <Button label="Add room" variant="primary" onClick={() => setSheetOpen(true)} />
      {pool.rooms.length === 0 ? (
        <EmptyState title="No rooms yet" />
      ) : (
        <InsetGroup>
          {pool.rooms.map((room) => (
            <InsetRow
              key={room.id}
              to="/stay/rooms/$roomId"
              params={{ roomId: room.id }}
              search={{ poolId }}
              title={`Room ${room.number} · ${room.type}`}
              subtitle={`${room.floor} · ${room.allotments.length}/${room.capacity} occupied`}
            />
          ))}
        </InsetGroup>
      )}
      <RoomFormSheet poolId={poolId} open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  )
}
