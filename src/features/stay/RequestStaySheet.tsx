import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Selector } from '@astryxdesign/core/Selector'
import { DateInput } from '@astryxdesign/core/DateInput'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { toISODate } from '#/lib/isoDate'
import { useStayMutations } from '#/lib/query/hooks'
import type { AccommodationRequestDraft, AccommodationRoomType } from '#/lib/services/types'

const ROOM_TYPE_OPTIONS: { value: AccommodationRoomType; label: string }[] = [
  { value: 'Single', label: 'Single' },
  { value: 'Twin', label: 'Twin' },
  { value: 'Triple', label: 'Triple' },
  { value: 'Dormitory', label: 'Dormitory' },
  { value: 'Suite', label: 'Suite' },
]

type RequestStaySheetProps = {
  open: boolean
  onClose: () => void
}

function isoDate(offsetDays: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  return date.toISOString().slice(0, 10)
}

export function RequestStaySheet({ open, onClose }: RequestStaySheetProps) {
  const { request } = useStayMutations()

  const form = useForm({
    defaultValues: {
      requestFor: 'Myself' as AccommodationRequestDraft['requestFor'],
      guestName: '',
      guestEmail: '',
      guestPhone: '',
      preferredType: 'Twin' as AccommodationRoomType,
      checkIn: isoDate(1),
      checkOut: isoDate(4),
      notes: '',
    },
    onSubmit: async ({ value }) => {
      const draft: AccommodationRequestDraft = {
        requestFor: value.requestFor,
        guestName: value.guestName,
        guestEmail: value.guestEmail,
        guestPhone: value.guestPhone,
        preferredType: value.preferredType,
        checkIn: new Date(value.checkIn),
        checkOut: new Date(value.checkOut),
        notes: value.notes,
      }
      await request.mutateAsync(draft)
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title="Request accommodation" onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="requestFor">
          {(field) => (
            <Selector
              label="Request for"
              value={field.state.value}
              onChange={(value) =>
                field.handleChange(value as AccommodationRequestDraft['requestFor'])
              }
              options={[
                { value: 'Myself', label: 'Myself' },
                { value: 'On behalf', label: 'On behalf of a guest' },
              ]}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="guestName">
          {(field) => (
            <TextInput
              label="Guest name"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="guestEmail">
          {(field) => (
            <TextInput
              type="email"
              label="Guest email"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="guestPhone">
          {(field) => (
            <TextInput
              label="Guest phone"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isOptional
            />
          )}
        </form.Field>
        <form.Field name="preferredType">
          {(field) => (
            <Selector
              label="Preferred room type"
              value={field.state.value}
              onChange={(value) => field.handleChange(value as AccommodationRoomType)}
              options={ROOM_TYPE_OPTIONS}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="checkIn">
          {(field) => (
            <DateInput
              label="Check-in"
              value={toISODate(field.state.value)}
              onChange={(value) => field.handleChange(value ?? '')}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="checkOut">
          {(field) => (
            <DateInput
              label="Check-out"
              value={toISODate(field.state.value)}
              onChange={(value) => field.handleChange(value ?? '')}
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
        {request.isError ? (
          <p style={{ color: 'var(--convene-red)', fontSize: 13, margin: 0 }}>
            Check-out must be after check-in.
          </p>
        ) : null}
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label="Submit request"
              variant="primary"
              size="lg"
              isLoading={isSubmitting || request.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </form>
    </BottomSheet>
  )
}
