import { Card } from '@astryxdesign/core/Card'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { useCurrentUser } from '#/lib/session'
import { useMyStay } from '#/lib/query/hooks'
import { formatDate } from '#/lib/format'

export function MyStayCard() {
  const user = useCurrentUser()
  const { data: status } = useMyStay(user?.id ?? '')

  return (
    <Card padding={4} variant="default">
      <VStack gap={1}>
        <Text type="label" weight="semibold" display="block">
          My stay
        </Text>
        <Text type="supporting" display="block">
          {status?.state ?? 'Not requested'}
        </Text>
        {status?.poolName ? (
          <Text type="supporting" display="block">
            {status.poolName} · Room {status.roomNumber}
          </Text>
        ) : null}
        {status?.checkIn ? (
          <Text type="supporting" size="4xs" display="block">
            {formatDate(status.checkIn)} → {formatDate(status.checkOut)}
          </Text>
        ) : null}
      </VStack>
    </Card>
  )
}
