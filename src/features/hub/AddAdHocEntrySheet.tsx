import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { useEntryMutations } from '#/lib/query/hooks'
import type { EventEntryDraft } from '#/lib/services/types'

type AddAdHocEntrySheetProps = {
  eventId: string
  open: boolean
  onClose: () => void
}

const emptyDraft: EventEntryDraft = { attendeeName: '', email: '', organization: '', gateNote: '' }

export function AddAdHocEntrySheet({ eventId, open, onClose }: AddAdHocEntrySheetProps) {
  const { addAdHoc } = useEntryMutations(eventId)

  const form = useForm({
    defaultValues: emptyDraft,
    onSubmit: async ({ value }) => {
      await addAdHoc.mutateAsync(value)
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title="Add walk-in entry" onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="attendeeName">
          {(field) => (
            <TextInput
              label="Attendee name"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
              hasAutoFocus
            />
          )}
        </form.Field>
        <form.Field name="organization">
          {(field) => (
            <TextInput
              label="Organization"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isOptional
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
              isOptional
            />
          )}
        </form.Field>
        <form.Field name="gateNote">
          {(field) => (
            <TextInput
              label="Gate note"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isOptional
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label="Add entry"
              variant="primary"
              size="lg"
              isLoading={isSubmitting || addAdHoc.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </form>
    </BottomSheet>
  )
}
