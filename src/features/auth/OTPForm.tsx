import { useForm } from '@tanstack/react-form'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { EmptyState } from '#/components/ui/EmptyState'
import { useSession } from '#/lib/session'
import { useResendOTPMutation, useVerifyOTPMutation } from '#/lib/query/hooks'

export function OTPForm() {
  const { pendingOTP } = useSession()
  const navigate = useNavigate()
  const verify = useVerifyOTPMutation()
  const resend = useResendOTPMutation()

  const form = useForm({
    defaultValues: { code: '' },
    onSubmit: async ({ value }) => {
      if (!pendingOTP) return
      await verify.mutateAsync({ challenge: pendingOTP, code: value.code })
      void navigate({ to: '/hub' })
    },
  })

  if (!pendingOTP) {
    return (
      <EmptyState
        title="No pending verification"
        message="Start over by signing in again."
        action={
          <Button label="Back to Sign In" variant="primary" onClick={() => void navigate({ to: '/sign-in' })} />
        }
      />
    )
  }

  return (
    <div className="convene-stack">
      <p className="convene-muted" style={{ margin: 0 }}>
        We sent a 6-digit code to <strong>{pendingOTP.email}</strong>.
      </p>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="code">
          {(field) => (
            <TextInput
              label="Verification code"
              value={field.state.value}
              onChange={(value) => field.handleChange(value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              isRequired
              hasAutoFocus
            />
          )}
        </form.Field>
        {verify.isError ? (
          <p style={{ color: 'var(--convene-red)', fontSize: 13, margin: 0 }}>
            Invalid or expired code. Try resending.
          </p>
        ) : null}
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label="Verify"
              variant="primary"
              size="lg"
              isLoading={isSubmitting || verify.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </form>
      <Button
        label="Resend code"
        variant="ghost"
        isLoading={resend.isPending}
        clickAction={() => resend.mutateAsync(pendingOTP).then(() => undefined)}
      />
    </div>
  )
}
