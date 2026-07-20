import { useNavigate } from '@tanstack/react-router'
import { Grid } from '@astryxdesign/core/Grid'
import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import type { Venue } from '#/lib/services/types'
import { EmptyState } from '#/components/ui/EmptyState'

type VenueCarouselProps = {
  venues: Venue[]
}

export function VenueCarousel({ venues }: VenueCarouselProps) {
  const navigate = useNavigate()

  if (venues.length === 0) {
    return <EmptyState title="No venues yet" />
  }

  return (
    <Grid columns={{ minWidth: 240, max: 3 }} gap={3} width="100%">
      {venues.map((venue) => (
        <ClickableCard
          key={venue.id}
          label={venue.name}
          padding={4}
          onClick={() =>
            void navigate({ to: '/hub/venues/$venueId', params: { venueId: venue.id } })
          }
        >
          <VStack gap={1}>
            <Text type="label" weight="semibold" display="block">
              {venue.name}
            </Text>
            <Text type="supporting" display="block" maxLines={2}>
              {venue.description ?? venue.venueType ?? 'Venue'}
            </Text>
            {venue.latestStatusUpdate ? (
              <Text type="supporting" size="4xs" display="block" maxLines={2}>
                {venue.latestStatusUpdate.message}
              </Text>
            ) : null}
          </VStack>
        </ClickableCard>
      ))}
    </Grid>
  )
}
