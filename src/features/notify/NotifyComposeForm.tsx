import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Switch } from '@astryxdesign/core/Switch'
import { useSendNotify } from '#/lib/query/hooks'
import type { NotificationDraft, NotificationScope } from '#/lib/services/types'

type NotifyComposeFormProps = {
  scope: NotificationScope
}

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}

export function NotifyComposeForm({ scope }: NotifyComposeFormProps) {
  const sendNotify = useSendNotify()

  const form = useForm({
    defaultValues: { subject: '', message: '', to: '', cc: '', notifyEndUser: true },
    onSubmit: async ({ value }) => {
      const draft: NotificationDraft = {
        subject: value.subject,
        message: value.message,
        to: splitList(value.to),
        cc: splitList(value.cc),
        notifyEndUser: value.notifyEndUser,
      }
      await sendNotify.mutateAsync({ draft, scope })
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
      <form.Field name="subject">
        {(field) => (
          <TextInput
            label="Subject"
            value={field.state.value}
            onChange={(value) => field.handleChange(value)}
            isRequired
          />
        )}
      </form.Field>
      <form.Field name="message">
        {(field) => (
          <TextArea
            label="Message"
            value={field.state.value}
            onChange={(value) => field.handleChange(value)}
            rows={4}
            isRequired
          />
        )}
      </form.Field>
      <form.Field name="to">
        {(field) => (
          <TextInput
            label="To"
            value={field.state.value}
            onChange={(value) => field.handleChange(value)}
            placeholder="comma separated emails"
            isOptional
          />
        )}
      </form.Field>
      <form.Field name="cc">
        {(field) => (
          <TextInput
            label="Cc"
            value={field.state.value}
            onChange={(value) => field.handleChange(value)}
            placeholder="comma separated emails"
            isOptional
          />
        )}
      </form.Field>
      <form.Field name="notifyEndUser">
        {(field) => (
          <Switch
            label="Notify end user"
            value={field.state.value}
            onChange={(checked) => field.handleChange(checked)}
          />
        )}
      </form.Field>
      {sendNotify.isError ? (
        <p style={{ color: 'var(--convene-red)', fontSize: 13, margin: 0 }}>
          Enter a subject and message before sending.
        </p>
      ) : null}
      <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
        {([canSubmit, isSubmitting]) => (
          <Button
            type="submit"
            label="Send notification"
            variant="primary"
            isLoading={isSubmitting || sendNotify.isPending}
            isDisabled={!canSubmit}
          />
        )}
      </form.Subscribe>
    </form>
  )
}
