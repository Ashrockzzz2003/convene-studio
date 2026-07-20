import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { useStayMutations } from '#/lib/query/hooks'
import type { RoomAllotmentDraft } from '#/lib/services/types'

type AllotRoomSheetProps = {
  roomId: string
  poolId: string
  open: boolean
  onClose: () => void
}

export function AllotRoomSheet({ roomId, poolId, open, onClose }: AllotRoomSheetProps) {
  const { assign } = useStayMutations()

  const form = useForm({
    defaultValues: { guestName: '', email: '', phone: '', notes: '' },
    onSubmit: async ({ value }) => {
      const draft: RoomAllotmentDraft = value
      await assign.mutateAsync({ roomId, poolId, draft })
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title="Allot room" onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="guestName">
          {(field) => (
            <TextInput
              label="Guest name"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
              hasAutoFocus
            />
          )}
        </form.Field>
        <form.Field name="email">
          {(field) => (
            <TextInput
              type="email"
              label="Email"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="phone">
          {(field) => (
            <TextInput
              label="Phone"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isOptional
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
        {assign.isError ? (
          <p style={{ color: 'var(--convene-red)', fontSize: 13, margin: 0 }}>
            This room is full or the guest is already allotted.
          </p>
        ) : null}
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label="Allot room"
              variant="primary"
              size="lg"
              isLoading={isSubmitting || assign.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </form>
    </BottomSheet>
  )
}
