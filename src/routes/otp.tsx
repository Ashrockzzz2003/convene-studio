import { createFileRoute } from '@tanstack/react-router'
import { AppFrame } from '#/components/shell/AppFrame'
import { TopBar } from '#/components/shell/TopBar'
import { OTPForm } from '#/features/auth/OTPForm'

export const Route = createFileRoute('/otp')({
  component: OTPPage,
})

function OTPPage() {
  return (
    <AppFrame>
      <TopBar title="Verify Code" showBack />
      <div className="convene-page-pad">
        <OTPForm />
      </div>
    </AppFrame>
  )
}
