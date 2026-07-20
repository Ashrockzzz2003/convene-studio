import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Selector } from '@astryxdesign/core/Selector'
import { DateInput } from '@astryxdesign/core/DateInput'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { toISODate } from '#/lib/isoDate'
import { usePosterEventRefs, usePosterMutations, usePosterVenueRefs } from '#/lib/query/hooks'
import type { PosterDraft, PosterType } from '#/lib/services/types'

const POSTER_TYPE_OPTIONS: { value: PosterType; label: string }[] = [
  { value: 'BANNER', label: 'Banner' },
  { value: 'FLEX', label: 'Flex' },
  { value: 'STANDEE', label: 'Standee' },
  { value: 'BACKDROP', label: 'Backdrop' },
  { value: 'DIGITAL_DISPLAY', label: 'Digital display' },
  { value: 'SOCIAL_MEDIA', label: 'Social media' },
  { value: 'BADGE', label: 'Badge' },
]

type PosterCreateSheetProps = {
  open: boolean
  onClose: () => void
}

export function PosterCreateSheet({ open, onClose }: PosterCreateSheetProps) {
  const { create } = usePosterMutations()
  const { data: venues = [] } = usePosterVenueRefs()

  const form = useForm({
    defaultValues: {
      title: '',
      details: '',
      posterType: 'BANNER' as PosterType,
      venueId: '',
      eventId: '',
      assignedDesigner: '',
      dueDate: '',
    },
    onSubmit: async ({ value }) => {
      const draft: PosterDraft = {
        title: value.title,
        details: value.details || undefined,
        posterType: value.posterType,
        venueId: value.venueId,
        eventId: value.eventId || undefined,
        assignedDesigner: value.assignedDesigner || undefined,
        dueDate: value.dueDate ? new Date(value.dueDate) : undefined,
      }
      await create.mutateAsync(draft)
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title="Request a poster" onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="title">
          {(field) => (
            <TextInput
              label="Title"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
              hasAutoFocus
            />
          )}
        </form.Field>
        <form.Field name="posterType">
          {(field) => (
            <Selector
              label="Poster type"
              value={field.state.value}
              onChange={(value) => field.handleChange(value as PosterType)}
              options={POSTER_TYPE_OPTIONS}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="venueId">
          {(field) => (
            <Selector
              label="Venue"
              value={field.state.value}
              onChange={(value) => {
                field.handleChange(value)
                form.setFieldValue('eventId', '')
              }}
              options={venues.map((venue) => ({ value: venue.id, label: venue.name }))}
              placeholder="Choose venue"
              isRequired
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.values.venueId}>
          {(venueId) => {
            const { data: events = [] } = usePosterEventRefs(venueId)
            return (
              <form.Field name="eventId">
                {(field) => (
                  <Selector
                    label="Linked event"
                    value={field.state.value}
                    onChange={(value) => field.handleChange(value ?? '')}
                    options={events.map((event) => ({ value: event.id, label: event.name }))}
                    placeholder={venueId ? 'Choose event (optional)' : 'Choose a venue first'}
                    isDisabled={!venueId}
                    hasClear
                    isOptional
                  />
                )}
              </form.Field>
            )
          }}
        </form.Subscribe>
        <form.Field name="assignedDesigner">
          {(field) => (
            <TextInput
              label="Assigned designer"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isOptional
            />
          )}
        </form.Field>
        <form.Field name="dueDate">
          {(field) => (
            <DateInput
              label="Due date"
              value={toISODate(field.state.value)}
              onChange={(value) => field.handleChange(value ?? '')}
              isOptional
              hasClear
            />
          )}
        </form.Field>
        <form.Field name="details">
          {(field) => (
            <TextArea
              label="Details"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isOptional
              rows={3}
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label="Request poster"
              variant="primary"
              size="lg"
              isLoading={isSubmitting || create.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </form>
    </BottomSheet>
  )
}