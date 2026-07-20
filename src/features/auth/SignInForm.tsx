import { useForm } from '@tanstack/react-form'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { useLoginMutation } from '#/lib/query/hooks'

export function SignInForm() {
  const navigate = useNavigate()
  const login = useLoginMutation()

  const form = useForm({
    defaultValues: { email: '', password: '' },
    onSubmit: async ({ value }) => {
      const result = await login.mutateAsync(value)
      if (result.kind === 'authenticated') {
        void navigate({ to: '/hub' })
      } else {
        void navigate({ to: '/otp' })
      }
    },
  })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
      style={{ width: '100%', maxWidth: 420 }}
    >
      <VStack gap={4} width="100%">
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
        <form.Field name="password">
          {(field) => (
            <TextInput
              type="password"
              label="Password"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              placeholder="••••••••"
              isRequired
            />
          )}
        </form.Field>
        {login.isError ? (
          <Text type="supporting" color="accent" display="block">
            Could not sign in. Please try again.
          </Text>
        ) : null}
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label="Sign In"
              variant="primary"
              size="lg"
              isLoading={isSubmitting || login.isPending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </VStack>
    </form>
  )
}
