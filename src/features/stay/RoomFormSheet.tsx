import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Selector } from '@astryxdesign/core/Selector'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { useStayMutations } from '#/lib/query/hooks'
import type { AccommodationRoom, AccommodationRoomDraft, AccommodationRoomType } from '#/lib/services/types'

const ROOM_TYPE_OPTIONS: { value: AccommodationRoomType; label: string }[] = [
  { value: 'Single', label: 'Single' },
  { value: 'Twin', label: 'Twin' },
  { value: 'Triple', label: 'Triple' },
  { value: 'Dormitory', label: 'Dormitory' },
  { value: 'Suite', label: 'Suite' },
]

type RoomFormSheetProps = {
  poolId: string
  open: boolean
  editing?: AccommodationRoom
  onClose: () => void
}

export function RoomFormSheet({ poolId, open, editing, onClose }: RoomFormSheetProps) {
  const { createRoom, updateRoom } = useStayMutations()
  const pending = editing ? updateRoom.isPending : createRoom.isPending

  const form = useForm({
    defaultValues: {
      number: editing?.number ?? '',
      floor: editing?.floor ?? '',
      type: editing?.type ?? ('Twin' as AccommodationRoomType),
      capacity: editing?.capacity ?? 2,
      notes: editing?.notes ?? '',
    },
    onSubmit: async ({ value }) => {
      const draft: AccommodationRoomDraft = {
        number: value.number,
        floor: value.floor,
        type: value.type,
        capacity: value.capacity,
        notes: value.notes,
      }
      if (editing) {
        await updateRoom.mutateAsync({ roomId: editing.id, poolId, draft })
      } else {
        await createRoom.mutateAsync({ poolId, draft })
      }
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title={editing ? 'Edit room' : 'Add room'} onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="number">
          {(field) => (
            <TextInput
              label="Room number"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
              hasAutoFocus
            />
          )}
        </form.Field>
        <form.Field name="floor">
          {(field) => (
            <TextInput
              label="Floor"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="type">
          {(field) => (
            <Selector
              label="Room type"
              value={field.state.value}
              onChange={(value) => field.handleChange(value as AccommodationRoomType)}
              options={ROOM_TYPE_OPTIONS}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="capacity">
          {(field) => (
            <NumberInput
              label="Capacity"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              min={1}
              max={10}
              isIntegerOnly
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="notes">
          {(field) => (
            <TextArea
              label="Notes"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isOptional
              rows={2}
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label={editing ? 'Save changes' : 'Add room'}
              variant="primary"
              size="lg"
              isLoading={isSubmitting || pending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </form>
    </BottomSheet>
  )
}
