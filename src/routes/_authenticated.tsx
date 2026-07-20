import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { AppFrame } from '#/components/shell/AppFrame'
import { sessionStore } from '#/lib/session'

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: () => {
    if (!sessionStore.state.user) {
      throw redirect({ to: '/welcome' })
    }
  },
  component: AuthenticatedLayout,
})

function AuthenticatedLayout() {
  return (
    <AppFrame withTabBar>
      <Outlet />
    </AppFrame>
  )
}
