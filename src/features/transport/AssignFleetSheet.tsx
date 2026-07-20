import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Selector } from '@astryxdesign/core/Selector'
import { DateTimeInput } from '@astryxdesign/core/DateTimeInput'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { toISODateTime } from '#/lib/isoDate'
import { useTransportMutations } from '#/lib/query/hooks'
import type { TransportCarType, TransportFleetAssignment, TransportPickupLocation } from '#/lib/services/types'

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

type AssignFleetSheetProps = {
  taskId: string
  open: boolean
  onClose: () => void
}

export function AssignFleetSheet({ taskId, open, onClose }: AssignFleetSheetProps) {
  const { assign } = useTransportMutations()

  const form = useForm({
    defaultValues: {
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
      const assignment: TransportFleetAssignment = {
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
      }
      await assign.mutateAsync({ taskId, assignment })
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title="Assign fleet" onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="requestedBy">
          {(field) => (
            <TextInput
              label="Requested by"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
              hasAutoFocus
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
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label="Assign fleet"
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
