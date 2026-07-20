import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { EntityHeader } from '#/components/ui/FilterChipBar'
import { EmptyState } from '#/components/ui/EmptyState'
import { StatusCapsule, toneForTransport } from '#/components/ui/StatusCapsule'
import { useTransportMutations, useTransportTask } from '#/lib/query/hooks'
import { isFleetRecorded, isTransportStatusActive } from '#/lib/services/types'
import { AssignFleetSheet } from '#/features/transport/AssignFleetSheet'
import { formatDateTime } from '#/lib/format'

type TransportDetailContentProps = {
  taskId: string
}

export function TransportDetailContent({ taskId }: TransportDetailContentProps) {
  const { data: task, isLoading } = useTransportTask(taskId)
  const { cancel, complete } = useTransportMutations()
  const [assignOpen, setAssignOpen] = useState(false)

  if (isLoading || !task) {
    return <EmptyState title="Loading trip…" />
  }

  const active = isTransportStatusActive(task.transportStatus)
  const fleetAssigned = isFleetRecorded(task.fleetMeta)
  const mapsUrl = task.selfServeMeta?.mapsUrl ?? task.fleetMeta?.mapsUrl

  return (
    <>
      <EntityHeader
        title={task.title}
        subtitle={task.desc}
        status={<StatusCapsule label={task.transportStatus} tone={toneForTransport(task.transportStatus)} />}
      />
      <div className="convene-page-pad convene-stack">
        <div className="convene-card">
          <p style={{ margin: '0 0 8px', fontWeight: 600 }}>Trip</p>
          <p className="convene-muted" style={{ margin: '0 0 4px' }}>
            Pickup: {task.selfServeMeta?.pickupLocation ?? task.fleetMeta?.pickupLocation ?? '—'}
          </p>
          <p className="convene-muted" style={{ margin: '0 0 4px' }}>
            Expected: {formatDateTime(task.startTime)}
          </p>
          {task.selfServeMeta?.notes ? (
            <p className="convene-muted" style={{ margin: 0 }}>
              {task.selfServeMeta.notes}
            </p>
          ) : null}
          {mapsUrl ? (
            <a href={mapsUrl} target="_blank" rel="noreferrer" className="convene-link">
              Open in Maps
            </a>
          ) : null}
        </div>

        <div className="convene-card">
          <p style={{ margin: '0 0 8px', fontWeight: 600 }}>Fleet</p>
          {fleetAssigned && task.fleetMeta ? (
            <>
              <p className="convene-muted" style={{ margin: '0 0 4px' }}>
                {task.fleetMeta.carModel} ({task.fleetMeta.carType}) · {task.fleetMeta.regNo}
              </p>
              <p className="convene-muted" style={{ margin: 0 }}>
                Driver: {task.fleetMeta.driverName} · {task.fleetMeta.driverContact}
              </p>
            </>
          ) : (
            <p className="convene-muted" style={{ margin: '0 0 12px' }}>
              No fleet allotted yet.
            </p>
          )}
          {active ? (
            <div style={{ marginTop: 12 }}>
              <Button
                label={fleetAssigned ? 'Reassign fleet' : 'Assign fleet'}
                variant="secondary"
                onClick={() => setAssignOpen(true)}
              />
            </div>
          ) : null}
        </div>

        {task.cancellationReason ? (
          <div className="convene-card">
            <p style={{ margin: '0 0 4px', fontWeight: 600 }}>Cancelled</p>
            <p className="convene-muted" style={{ margin: 0 }}>
              {task.cancellationReason}
            </p>
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 8 }}>
          {task.transportStatus === 'ALLOTTED' ? (
            <Button
              label="Mark complete"
              variant="primary"
              isLoading={complete.isPending}
              clickAction={() => complete.mutateAsync(taskId).then(() => undefined)}
            />
          ) : null}
          {active ? (
            <Button
              label="Cancel request"
              variant="destructive"
              isLoading={cancel.isPending}
              clickAction={() => cancel.mutateAsync(taskId).then(() => undefined)}
            />
          ) : null}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <Link
            to="/status/$targetType/$targetId"
            params={{ targetType: 'transport', targetId: taskId }}
            className="convene-link"
          >
            Status updates
          </Link>
          <Link
            to="/notify/$scope/$targetId"
            params={{ scope: 'transport', targetId: taskId }}
            className="convene-link"
          >
            Notify
          </Link>
        </div>
      </div>
      <AssignFleetSheet taskId={taskId} open={assignOpen} onClose={() => setAssignOpen(false)} />
    </>
  )
}
