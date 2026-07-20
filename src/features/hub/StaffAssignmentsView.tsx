import { useMemo, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { useStaffAssignments, useStaffMembers } from '#/lib/query/hooks'
import { StaffAssignmentSheet } from '#/features/hub/StaffAssignmentSheet'
import type { StaffAssignment, StaffAssignmentTarget } from '#/lib/services/types'
import { formatDateTime } from '#/lib/format'

type StaffAssignmentsViewProps = {
  target: StaffAssignmentTarget
}

export function StaffAssignmentsView({ target }: StaffAssignmentsViewProps) {
  const { data: assignments = [] } = useStaffAssignments(target)
  const { data: staff = [] } = useStaffMembers()
  const [editing, setEditing] = useState<StaffAssignment | undefined>(undefined)
  const [sheetOpen, setSheetOpen] = useState(false)

  const staffById = useMemo(() => new Map(staff.map((member) => [member.id, member])), [staff])

  return (
    <div className="convene-page-pad convene-stack">
      <Button
        label="Add assignment"
        variant="primary"
        onClick={() => {
          setEditing(undefined)
          setSheetOpen(true)
        }}
      />
      {assignments.length === 0 ? (
        <EmptyState title="No staff assigned yet" />
      ) : (
        <InsetGroup>
          {assignments.map((assignment) => (
            <InsetRow
              key={assignment.id}
              title={staffById.get(assignment.staffID)?.name ?? 'Unknown staff'}
              subtitle={`${assignment.role} · ${formatDateTime(assignment.startTime)}`}
              onClick={() => {
                setEditing(assignment)
                setSheetOpen(true)
              }}
            />
          ))}
        </InsetGroup>
      )}
      <StaffAssignmentSheet
        target={target}
        staff={staff}
        open={sheetOpen}
        editing={editing}
        onClose={() => setSheetOpen(false)}
      />
    </div>
  )
}
