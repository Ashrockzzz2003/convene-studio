import { Outlet, createRootRoute } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { Theme } from '@astryxdesign/core/theme'

import { queryClient } from '#/lib/query/client'
import { conveneTheme } from '#/lib/theme/convene'

import '../styles.css'

export const Route = createRootRoute({
  component: RootComponent,
})

function RootComponent() {
  return (
    <QueryClientProvider client={queryClient}>
      <Theme theme={conveneTheme} mode="light">
        <Outlet />
      </Theme>
    </QueryClientProvider>
  )
}
