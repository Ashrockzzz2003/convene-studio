import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Selector } from '@astryxdesign/core/Selector'
import { DateTimeInput } from '@astryxdesign/core/DateTimeInput'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { toISODateTime } from '#/lib/isoDate'
import { useTransportMutations } from '#/lib/query/hooks'
import type {
  CreateAndAllotCabBody,
  TransportCarType,
  TransportPickupLocation,
} from '#/lib/services/types'

const PICKUP_OPTIONS: { value: TransportPickupLocation; label: string }[] = [
  { value: 'AIRPORT', label: 'Airport' },
  { value: 'RAILWAY_STATION', label: 'Railway station' },
  { value: 'GOOGLE_MAPS_URL', label: 'Google Maps link' },
]

const CAR_TYPE_OPTIONS: { value: TransportCarType; label: string }[] = [
  { value: 'AMRITA', label: 'Amrita fleet' },
  { value: 'RED_TAXI', label: 'Red taxi' },
  { value: 'OTHER', label: 'Other' },
]

type CreateAndAllotSheetProps = {
  open: boolean
  onClose: () => void
}

export function CreateAndAllotSheet({ open, onClose }: CreateAndAllotSheetProps) {
  const { createAndAllot } = useTransportMutations()

  const form = useForm({
    defaultValues: {
      guestName: '',
      notes: '',
      requestedBy: '',
      regNo: '',
      driverName: '',
      driverContact: '',
      carModel: '',
      carType: 'AMRITA' as TransportCarType,
      expectedTimeOfArrival: '',
      pickupLocation: 'AIRPORT' as TransportPickupLocation,
      mapsUrl: '',
    },
    onSubmit: async ({ value }) => {
      const body: CreateAndAllotCabBody = {
        guestName: value.guestName,
        notes: value.notes || undefined,
        assignment: {
          requestedBy: value.requestedBy,
          regNo: value.regNo,
          driverName: value.driverName,
          driverContact: value.driverContact,
          carModel: value.carModel,
          carType: value.carType,
          expectedTimeOfArrival: value.expectedTimeOfArrival
            ? new Date(value.expectedTimeOfArrival).toISOString()
            : new Date().toISOString(),
          pickupLocation: value.pickupLocation,
          mapsUrl: value.mapsUrl || undefined,
        },
      }
      await createAndAllot.mutateAsync(body)
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title="Create & allot cab" onClose={onClose}>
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
        <form.Field name="requestedBy">
          {(field) => (
            <TextInput
              label="Requested by"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="regNo">
          {(field) => (
            <TextInput
              label="Vehicle reg. no."
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="driverName">
          {(field) => (
            <TextInput
              label="Driver name"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="driverContact">
          {(field) => (
            <TextInput
              label="Driver contact"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="carModel">
          {(field) => (
            <TextInput
              label="Car model"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="carType">
          {(field) => (
            <Selector
              label="Car type"
              value={field.state.value}
              onChange={(value) => field.handleChange(value as TransportCarType)}
              options={CAR_TYPE_OPTIONS}
              isRequired
            />
          )}
        </form.Field>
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
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label="Create & allot"
              variant="primary"
              size="lg"
              isLoading={isSubmitting || createAndAllot.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </form>
    </BottomSheet>
  )
}
