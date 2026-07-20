import { createFileRoute } from '@tanstack/react-router'
import { AppFrame } from '#/components/shell/AppFrame'
import { TopBar } from '#/components/shell/TopBar'
import { ForgotPasswordFlow } from '#/features/auth/ForgotPasswordFlow'

export const Route = createFileRoute('/forgot-password')({
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  return (
    <AppFrame>
      <TopBar title="Reset Password" showBack />
      <div className="convene-page-pad">
        <ForgotPasswordFlow />
      </div>
    </AppFrame>
  )
}
