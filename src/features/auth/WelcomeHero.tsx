import { useNavigate } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { VStack } from '@astryxdesign/core/VStack'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'

export function WelcomeHero() {
  const navigate = useNavigate()

  return (
    <VStack
      gap={8}
      hAlign="center"
      vAlign="center"
      padding={6}
      height="100%"
      width="100%"
      justify="center"
      align="center"
    >
      <VStack gap={4} hAlign="center" align="center" maxWidth={360} width="100%">
        <div
          style={{
            width: 80,
            height: 80,
            borderRadius: 24,
            background: 'linear-gradient(145deg, #1A73E8 0%, #1557B0 100%)',
            color: '#fff',
            display: 'grid',
            placeItems: 'center',
            fontSize: 36,
            fontWeight: 700,
            boxShadow: '0 16px 32px rgba(26, 115, 232, 0.3)',
          }}
        >
          C
        </div>
        <Heading level={1} type="display-2" justify="center">
          Convene
        </Heading>
        <Text type="supporting" display="block" justify="center">
          Run your event operations — venues, transport, stay, finance, and PR — from one place.
        </Text>
      </VStack>
      <VStack gap={2} maxWidth={320} width="100%" hAlign="stretch">
        <Button
          label="Sign In"
          variant="primary"
          size="lg"
          onClick={() => void navigate({ to: '/sign-in' })}
        />
      </VStack>
    </VStack>
  )
}
