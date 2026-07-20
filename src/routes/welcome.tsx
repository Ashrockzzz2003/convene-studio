import { createFileRoute } from '@tanstack/react-router'
import { AppFrame } from '#/components/shell/AppFrame'
import { WelcomeHero } from '#/features/auth/WelcomeHero'

export const Route = createFileRoute('/welcome')({
  component: WelcomePage,
})

function WelcomePage() {
  return (
    <AppFrame>
      <WelcomeHero />
    </AppFrame>
  )
}
