import { createFileRoute, redirect } from '@tanstack/react-router'
import { sessionStore } from '#/lib/session'

export const Route = createFileRoute('/')({
  beforeLoad: () => {
    throw redirect({ to: sessionStore.state.user ? '/hub' : '/welcome' })
  },
})
