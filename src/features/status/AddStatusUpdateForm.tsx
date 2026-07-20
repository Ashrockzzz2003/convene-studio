import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextArea } from '@astryxdesign/core/TextArea'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { useStatusMutations } from '#/lib/query/hooks'
import type { StatusTarget, StatusUpdateCategory } from '#/lib/services/types'

type AddStatusUpdateFormProps = {
  target: StatusTarget
}

export function AddStatusUpdateForm({ target }: AddStatusUpdateFormProps) {
  const { create } = useStatusMutations(target)

  const form = useForm({
    defaultValues: { message: '', category: 'INFO' as StatusUpdateCategory },
    onSubmit: async ({ value }) => {
      if (!value.message.trim()) return
      await create.mutateAsync(value)
      form.reset()
    },
  })

  return (
    <form
      className="convene-stack"
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
    >
      <form.Field name="category">
        {(field) => (
          <SegmentedControl
            label="Category"
            value={field.state.value}
            onChange={(value) => field.handleChange(value as StatusUpdateCategory)}
            layout="fill"
          >
            <SegmentedControlItem value="INFO" label="Info" />
            <SegmentedControlItem value="WARNING" label="Warning" />
            <SegmentedControlItem value="BLOCKER" label="Blocker" />
            <SegmentedControlItem value="GENERAL" label="General" />
          </SegmentedControl>
        )}
      </form.Field>
      <form.Field name="message">
        {(field) => (
          <TextArea
            label="Update"
            isLabelHidden
            value={field.state.value}
            onChange={(value) => field.handleChange(value)}
            placeholder="Share a status update…"
            rows={3}
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
        {([canSubmit, isSubmitting]) => (
          <Button
            type="submit"
            label="Post update"
            variant="primary"
            isLoading={isSubmitting || create.isPending}
            isDisabled={!canSubmit}
          />
        )}
      </form.Subscribe>
    </form>
  )
}
