import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Selector } from '@astryxdesign/core/Selector'
import { DateTimeInput } from '@astryxdesign/core/DateTimeInput'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { toISODateTime } from '#/lib/isoDate'
import { newId } from '#/lib/services/delay'
import { useAssignmentMutations } from '#/lib/query/hooks'
import type {
  StaffAllotmentStatus,
  StaffAssignment,
  StaffAssignmentTarget,
  StaffMember,
} from '#/lib/services/types'

const STATUS_OPTIONS: { value: StaffAllotmentStatus; label: string }[] = [
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'ONGOING', label: 'Ongoing' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'AT_RISK', label: 'At risk' },
  { value: 'DANGER', label: 'Danger' },
]

type StaffAssignmentSheetProps = {
  target: StaffAssignmentTarget
  staff: StaffMember[]
  open: boolean
  editing?: StaffAssignment
  onClose: () => void
}

function toLocalInput(date?: Date): string {
  if (!date) return ''
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16)
}

export function StaffAssignmentSheet({ target, staff, open, editing, onClose }: StaffAssignmentSheetProps) {
  const { save, remove } = useAssignmentMutations(target)

  const form = useForm({
    defaultValues: {
      staffID: editing?.staffID ?? '',
      role: editing?.role ?? '',
      status: editing?.status ?? ('UPCOMING' as StaffAllotmentStatus),
      startTime: toLocalInput(editing?.startTime),
      endTime: toLocalInput(editing?.endTime),
    },
    onSubmit: async ({ value }) => {
      const assignment: StaffAssignment = {
        id: editing?.id ?? newId(),
        staffID: value.staffID,
        target,
        role: value.role,
        status: value.status,
        startTime: value.startTime ? new Date(value.startTime) : undefined,
        endTime: value.endTime ? new Date(value.endTime) : undefined,
      }
      await save.mutateAsync(assignment)
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title={editing ? 'Edit assignment' : 'Add assignment'} onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="staffID">
          {(field) => (
            <Selector
              label="Staff member"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              options={staff.map((member) => ({ value: member.id, label: member.name }))}
              placeholder="Choose staff"
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="role">
          {(field) => (
            <TextInput
              label="Role"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              placeholder="e.g. Stage crew"
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="status">
          {(field) => (
            <Selector
              label="Status"
              value={field.state.value}
              onChange={(value) => field.handleChange(value as StaffAllotmentStatus)}
              options={STATUS_OPTIONS}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="startTime">
          {(field) => (
            <DateTimeInput
              label="Start time"
              value={toISODateTime(field.state.value)}
              onChange={(value) => field.handleChange(value ?? '')}
              hasClear
            />
          )}
        </form.Field>
        <form.Field name="endTime">
          {(field) => (
            <DateTimeInput
              label="End time"
              value={toISODateTime(field.state.value)}
              onChange={(value) => field.handleChange(value ?? '')}
              hasClear
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label={editing ? 'Save changes' : 'Add assignment'}
              variant="primary"
              size="lg"
              isLoading={isSubmitting || save.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
        {editing ? (
          <Button
            label="Remove assignment"
            variant="destructive"
            isLoading={remove.isPending}
            clickAction={() => remove.mutateAsync(editing.id).then(() => onClose())}
          />
        ) : null}
      </form>
    </BottomSheet>
  )
}
