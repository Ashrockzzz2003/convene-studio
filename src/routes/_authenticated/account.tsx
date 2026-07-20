import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { AccountProfile } from '#/features/auth/AccountProfile'

export const Route = createFileRoute('/_authenticated/account')({
  component: AccountPage,
})

function AccountPage() {
  return (
    <>
      <TopBar title="Account" showBack />
      <AccountProfile />
    </>
  )
}
