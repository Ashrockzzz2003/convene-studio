import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { AppFrame } from '#/components/shell/AppFrame'
import { TopBar } from '#/components/shell/TopBar'
import { PageStack } from '#/components/ui/PageStack'
import { SignInForm } from '#/features/auth/SignInForm'

export const Route = createFileRoute('/sign-in')({
  component: SignInPage,
})

function SignInPage() {
  const navigate = useNavigate()

  return (
    <AppFrame>
      <TopBar title="Sign In" showBack />
      <PageStack>
        <SignInForm />
        <Button
          label="Forgot password?"
          variant="ghost"
          onClick={() => void navigate({ to: '/forgot-password' })}
        />
      </PageStack>
    </AppFrame>
  )
}
