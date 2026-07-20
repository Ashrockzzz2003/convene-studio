import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Section } from '@astryxdesign/core/Section'
import { VStack } from '@astryxdesign/core/VStack'
import { Button } from '@astryxdesign/core/Button'
import { TopBar } from '#/components/shell/TopBar'
import { SectionHeader } from '#/components/ui/FilterChipBar'
import { PageStack } from '#/components/ui/PageStack'
import { PullToRefresh } from '#/components/ui/PullToRefresh'
import { RefreshButton } from '#/components/ui/RefreshButton'
import { EmptyState } from '#/components/ui/EmptyState'
import { queryKeys } from '#/lib/query/keys'
import { useSampleVenues, useSampleEvents } from '#/lib/query/hooks'
import { VenueCarousel } from '#/features/hub/VenueCarousel'
import { EventCarousel } from '#/features/hub/EventCarousel'
import { HubSearchBar } from '#/features/hub/HubSearchBar'
import { HubQuickLinks } from '#/features/hub/HubQuickLinks'

export const Route = createFileRoute('/_authenticated/hub/')({
  component: HubHome,
})

function HubHome() {
  const navigate = useNavigate()
  const venues = useSampleVenues(6)
  const events = useSampleEvents(6)
  const loading = venues.isLoading || events.isLoading

  return (
    <>
      <TopBar title="Hub" trailing={<RefreshButton queryKey={queryKeys.venues.all} />} />
      <PullToRefresh queryKeys={[queryKeys.venues.all, queryKeys.events.all]}>
        <PageStack>
          <HubSearchBar />
          {loading ? (
            <EmptyState title="Loading hub…" />
          ) : (
            <>
              <Section variant="transparent" padding={0}>
                <VStack gap={3}>
                  <SectionHeader
                    title="Venues"
                    action={
                      <Button
                        label="View all"
                        variant="ghost"
                        size="sm"
                        onClick={() => void navigate({ to: '/hub/venues', search: { q: '' } })}
                      />
                    }
                  />
                  {(venues.data?.length ?? 0) === 0 ? (
                    <EmptyState title="No venues" message="Pull to refresh or check back later." />
                  ) : (
                    <VenueCarousel venues={venues.data ?? []} />
                  )}
                </VStack>
              </Section>

              <Section variant="transparent" padding={0}>
                <VStack gap={3}>
                  <SectionHeader
                    title="Upcoming events"
                    action={
                      <Button
                        label="View all"
                        variant="ghost"
                        size="sm"
                        onClick={() => void navigate({ to: '/hub/events', search: { q: '' } })}
                      />
                    }
                  />
                  {(events.data?.length ?? 0) === 0 ? (
                    <EmptyState title="No upcoming events" />
                  ) : (
                    <EventCarousel items={events.data ?? []} />
                  )}
                </VStack>
              </Section>

              <HubQuickLinks />
            </>
          )}
        </PageStack>
      </PullToRefresh>
    </>
  )
}
