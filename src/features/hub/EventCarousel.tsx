import { useNavigate } from '@tanstack/react-router'
import { Grid } from '@astryxdesign/core/Grid'
import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import type { HubEventItem } from '#/lib/services/types'
import { EmptyState } from '#/components/ui/EmptyState'
import { formatDateTime } from '#/lib/format'

type EventCarouselProps = {
  items: HubEventItem[]
}

export function EventCarousel({ items }: EventCarouselProps) {
  const navigate = useNavigate()

  if (items.length === 0) {
    return <EmptyState title="No upcoming events" />
  }

  return (
    <Grid columns={{ minWidth: 240, max: 3 }} gap={3} width="100%">
      {items.map(({ event, venueName }) => (
        <ClickableCard
          key={event.id}
          label={event.name}
          padding={4}
          onClick={() =>
            void navigate({ to: '/hub/events/$eventId', params: { eventId: event.id } })
          }
        >
          <VStack gap={1}>
            <Text type="label" weight="semibold" display="block">
              {event.name}
            </Text>
            <Text type="supporting" display="block" maxLines={2}>
              {venueName} · {formatDateTime(event.startTime)}
            </Text>
            <Text type="supporting" size="4xs" display="block" maxLines={2}>
              {event.statusSummary}
            </Text>
          </VStack>
        </ClickableCard>
      ))}
    </Grid>
  )
}
