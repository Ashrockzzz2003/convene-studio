import { Section } from '@astryxdesign/core/Section'
import { VStack } from '@astryxdesign/core/VStack'
import { SectionHeader } from '#/components/ui/FilterChipBar'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'

export function HubQuickLinks() {
  return (
    <Section variant="transparent" padding={0}>
      <VStack gap={3}>
        <SectionHeader title="Shortcuts" />
        <InsetGroup>
          <InsetRow title="Staff directory" subtitle="Search and manage staff" to="/hub/staff" />
          <InsetRow title="Account" subtitle="Profile and sign out" to="/account" />
        </InsetGroup>
      </VStack>
    </Section>
  )
}
