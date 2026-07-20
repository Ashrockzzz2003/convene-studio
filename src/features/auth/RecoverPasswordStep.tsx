import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useResetPasswordMutation } from '#/lib/query/hooks'
import type { AuthChallenge } from '#/lib/services/types'

type RecoverPasswordStepProps = {
  challenge: AuthChallenge
  onReset: () => void
}

export function RecoverPasswordStep({ challenge, onReset }: RecoverPasswordStepProps) {
  const resetPassword = useResetPasswordMutation()

  const form = useForm({
    defaultValues: { code: '', newPassword: '' },
    onSubmit: async ({ value }) => {
      await resetPassword.mutateAsync({
        challenge,
        code: value.code,
        newPassword: value.newPassword,
      })
      onReset()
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
        Enter the 6-digit code sent to <strong>{challenge.email}</strong> and choose a new
        password.
      </p>
      <form.Field name="code">
        {(field) => (
          <TextInput
            label="Reset code"
            value={field.state.value}
            onChange={(value) => field.handleChange(value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            isRequired
            hasAutoFocus
          />
        )}
      </form.Field>
      <form.Field name="newPassword">
        {(field) => (
          <TextInput
            type="password"
            label="New password"
            value={field.state.value}
            onChange={(value) => field.handleChange(value)}
            description="At least 8 characters"
            isRequired
          />
        )}
      </form.Field>
      {resetPassword.isError ? (
        <p style={{ color: 'var(--convene-red)', fontSize: 13, margin: 0 }}>
          Could not reset password. Check the code and try a longer password.
        </p>
      ) : null}
      <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
        {([canSubmit, isSubmitting]) => (
          <Button
            type="submit"
            label="Reset password"
            variant="primary"
            size="lg"
            isLoading={isSubmitting || resetPassword.isPending}
            isDisabled={!canSubmit}
          />
        )}
      </form.Subscribe>
    </form>
  )
}
