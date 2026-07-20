import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useRecoverMutation } from '#/lib/query/hooks'

type RecoverEmailStepProps = {
  onSent: () => void
}

export function RecoverEmailStep({ onSent }: RecoverEmailStepProps) {
  const recover = useRecoverMutation()

  const form = useForm({
    defaultValues: { email: '' },
    onSubmit: async ({ value }) => {
      await recover.mutateAsync(value.email)
      onSent()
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
      <p className="convene-muted" style={{ margin: 0 }}>
        Enter your account email and we will send a reset code.
      </p>
      <form.Field name="email">
        {(field) => (
          <TextInput
            type="email"
            label="Email"
            value={field.state.value}
            onChange={(value) => field.handleChange(value)}
            placeholder="you@example.com"
            isRequired
            hasAutoFocus
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
        {([canSubmit, isSubmitting]) => (
          <Button
            type="submit"
            label="Send reset code"
            variant="primary"
            size="lg"
            isLoading={isSubmitting || recover.isPending}
            isDisabled={!canSubmit}
          />
        )}
      </form.Subscribe>
    </form>
  )
}
