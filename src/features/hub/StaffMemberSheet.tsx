import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Selector } from '@astryxdesign/core/Selector'
import { MultiSelector } from '@astryxdesign/core/MultiSelector'
import { Switch } from '@astryxdesign/core/Switch'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { newId } from '#/lib/services/delay'
import { useStaffMutations } from '#/lib/query/hooks'
import type { StaffCategory, StaffMember, Vertical } from '#/lib/services/types'

const CATEGORY_OPTIONS: { value: StaffCategory; label: string }[] = [
  { value: 'COLLEGE_STAFF', label: 'College staff' },
  { value: 'STUDENT', label: 'Student' },
  { value: 'OTHER', label: 'Other' },
]

const VERTICAL_OPTIONS: { value: Vertical; label: string }[] = [
  { value: 'HALL', label: 'Hall' },
  { value: 'TRANSPORT', label: 'Transport' },
  { value: 'PR', label: 'PR' },
  { value: 'DESIGN', label: 'Design' },
  { value: 'FINANCE', label: 'Finance' },
  { value: 'FOOD', label: 'Food' },
  { value: 'SPONSOR', label: 'Sponsor' },
  { value: 'MISC', label: 'Misc' },
]

type StaffMemberSheetProps = {
  open: boolean
  editing?: StaffMember
  onClose: () => void
}

export function StaffMemberSheet({ open, editing, onClose }: StaffMemberSheetProps) {
  const { save, remove } = useStaffMutations()

  const form = useForm({
    defaultValues: {
      name: editing?.name ?? '',
      email: editing?.email ?? '',
      phone: editing?.phone ?? '',
      category: editing?.category ?? ('STUDENT' as StaffCategory),
      verticals: editing?.verticals ?? ([] as Vertical[]),
      isAvailable: editing?.isAvailable ?? true,
    },
    onSubmit: async ({ value }) => {
      const member: StaffMember = {
        id: editing?.id ?? newId(),
        name: value.name,
        email: value.email,
        phone: value.phone,
        category: value.category,
        verticals: value.verticals,
        isAvailable: value.isAvailable,
      }
      await save.mutateAsync(member)
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title={editing ? 'Edit staff member' : 'Add staff member'} onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="name">
          {(field) => (
            <TextInput
              label="Name"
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
        <form.Field name="category">
          {(field) => (
            <Selector
              label="Category"
              value={field.state.value}
              onChange={(value) => field.handleChange(value as StaffCategory)}
              options={CATEGORY_OPTIONS}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="verticals">
          {(field) => (
            <MultiSelector
              label="Verticals"
              value={field.state.value}
              onChange={(value) => field.handleChange(value as Vertical[])}
              options={VERTICAL_OPTIONS}
              placeholder="Choose verticals"
            />
          )}
        </form.Field>
        <form.Field name="isAvailable">
          {(field) => (
            <Switch
              label="Available for assignment"
              value={field.state.value}
              onChange={(checked) => field.handleChange(checked)}
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label={editing ? 'Save changes' : 'Add staff member'}
              variant="primary"
              size="lg"
              isLoading={isSubmitting || save.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
        {editing ? (
          <Button
            label="Remove staff member"
            variant="destructive"
            isLoading={remove.isPending}
            clickAction={() => remove.mutateAsync(editing.id).then(() => onClose())}
          />
        ) : null}
      </form>
    </BottomSheet>
  )
}
