import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Selector } from '@astryxdesign/core/Selector'
import { DateTimeInput } from '@astryxdesign/core/DateTimeInput'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { toISODateTime } from '#/lib/isoDate'
import { useTransportMutations } from '#/lib/query/hooks'
import type { RequestCabBody, TransportPickupLocation } from '#/lib/services/types'

const PICKUP_OPTIONS: { value: TransportPickupLocation; label: string }[] = [
  { value: 'AIRPORT', label: 'Airport' },
  { value: 'RAILWAY_STATION', label: 'Railway station' },
  { value: 'GOOGLE_MAPS_URL', label: 'Google Maps link' },
]

type BookCabSheetProps = {
  open: boolean
  onClose: () => void
}

export function BookCabSheet({ open, onClose }: BookCabSheetProps) {
  const { book } = useTransportMutations()

  const form = useForm({
    defaultValues: {
      pickupLocation: 'AIRPORT' as TransportPickupLocation,
      expectedTimeOfArrival: '',
      mapsUrl: '',
      notes: '',
    },
    onSubmit: async ({ value }) => {
      const body: RequestCabBody = {
        pickupLocation: value.pickupLocation,
        expectedTimeOfArrival: value.expectedTimeOfArrival
          ? new Date(value.expectedTimeOfArrival).toISOString()
          : new Date().toISOString(),
        mapsUrl: value.mapsUrl || undefined,
        notes: value.notes || undefined,
      }
      await book.mutateAsync(body)
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title="Book a cab" onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="pickupLocation">
          {(field) => (
            <Selector
              label="Pickup location"
              value={field.state.value}
              onChange={(value) => field.handleChange(value as TransportPickupLocation)}
              options={PICKUP_OPTIONS}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="expectedTimeOfArrival">
          {(field) => (
            <DateTimeInput
              label="Expected arrival"
              value={toISODateTime(field.state.value)}
              onChange={(value) => field.handleChange(value ?? '')}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="mapsUrl">
          {(field) => (
            <TextInput
              label="Maps URL"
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
        {book.isError ? (
          <p style={{ color: 'var(--convene-red)', fontSize: 13, margin: 0 }}>
            You already have an active cab request.
          </p>
        ) : null}
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label="Request cab"
              variant="primary"
              size="lg"
              isLoading={isSubmitting || book.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </form>
    </BottomSheet>
  )
}
