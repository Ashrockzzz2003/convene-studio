import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { usePool, useStayMutations } from '#/lib/query/hooks'
import { AllotRoomSheet } from '#/features/stay/AllotRoomSheet'
import { RoomFormSheet } from '#/features/stay/RoomFormSheet'
import { formatDateTime } from '#/lib/format'

type RoomDetailContentProps = {
  roomId: string
  poolId: string
}

export function RoomDetailContent({ roomId, poolId }: RoomDetailContentProps) {
  const { data: pool, isLoading } = usePool(poolId)
  const { unassign, deleteRoom } = useStayMutations()
  const [allotOpen, setAllotOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const navigate = useNavigate()

  const room = pool?.rooms.find((item) => item.id === roomId)

  if (isLoading || !room) {
    return <EmptyState title="Loading room…" />
  }

  const availableBeds = room.capacity - room.allotments.length

  return (
    <div className="convene-page-pad convene-stack">
      <div className="convene-card convene-card--elevated">
        <p style={{ margin: '0 0 4px', fontWeight: 600 }}>
          Room {room.number} · {room.type}
        </p>
        <p className="convene-muted" style={{ margin: 0 }}>
          {room.floor} · {availableBeds} of {room.capacity} beds free
        </p>
        {room.notes ? (
          <p className="convene-muted" style={{ margin: '8px 0 0' }}>
            {room.notes}
          </p>
        ) : null}
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <Button
          label="Allot room"
          variant="primary"
          isDisabled={availableBeds <= 0}
          onClick={() => setAllotOpen(true)}
        />
        <Button label="Edit" variant="secondary" onClick={() => setEditOpen(true)} />
      </div>

      {room.allotments.length === 0 ? (
        <EmptyState title="No guests allotted" />
      ) : (
        <InsetGroup>
          {room.allotments.map((allotment) => (
            <InsetRow
              key={allotment.id}
              title={allotment.guest.name}
              subtitle={`${allotment.guest.email} · ${formatDateTime(allotment.allottedAt)}`}
              trailing={
                <Button
                  label="Unassign"
                  variant="ghost"
                  size="sm"
                  isLoading={unassign.isPending}
                  clickAction={() =>
                    unassign.mutateAsync({ allotmentId: allotment.id, roomId, poolId }).then(() => undefined)
                  }
                />
              }
            />
          ))}
        </InsetGroup>
      )}

      <Button
        label="Delete room"
        variant="destructive"
        isLoading={deleteRoom.isPending}
        clickAction={() =>
          deleteRoom
            .mutateAsync({ roomId, poolId })
            .then(() => void navigate({ to: '/stay/pools/$poolId', params: { poolId } }))
        }
      />

      <AllotRoomSheet roomId={roomId} poolId={poolId} open={allotOpen} onClose={() => setAllotOpen(false)} />
      <RoomFormSheet poolId={poolId} open={editOpen} editing={room} onClose={() => setEditOpen(false)} />
    </div>
  )
}
