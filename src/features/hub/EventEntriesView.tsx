import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { StatusCapsule } from '#/components/ui/StatusCapsule'
import { EmptyState } from '#/components/ui/EmptyState'
import { useEventEntries } from '#/lib/query/hooks'
import { AddAdHocEntrySheet } from '#/features/hub/AddAdHocEntrySheet'
import { formatDateTime } from '#/lib/format'

type EventEntriesViewProps = {
  eventId: string
}

export function EventEntriesView({ eventId }: EventEntriesViewProps) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const { data: entries = [] } = useEventEntries(eventId)
  const registeredCount = entries.filter((entry) => entry.kind === 'REGISTERED').length
  const adHocCount = entries.length - registeredCount

  return (
    <div className="convene-page-pad convene-stack">
      <div style={{ display: 'flex', gap: 8 }}>
        <StatCard label="Total" value={entries.length} />
        <StatCard label="Registered" value={registeredCount} />
        <StatCard label="Walk-in" value={adHocCount} />
      </div>
      <Button label="Add walk-in entry" variant="primary" onClick={() => setSheetOpen(true)} />
      {entries.length === 0 ? (
        <EmptyState title="No entries yet" message="Gate check-ins will appear here." />
      ) : (
        <InsetGroup>
          {entries.map((entry) => (
            <InsetRow
              key={entry.id}
              title={entry.attendeeName}
              subtitle={`${entry.organization ?? 'No organization'} · ${formatDateTime(entry.enteredAt)}`}
              trailing={
                <StatusCapsule
                  label={entry.kind === 'REGISTERED' ? 'Registered' : 'Walk-in'}
                  tone={entry.kind === 'REGISTERED' ? 'blue' : 'yellow'}
                />
              }
            />
          ))}
        </InsetGroup>
      )}
      <AddAdHocEntrySheet eventId={eventId} open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="convene-card" style={{ flex: 1, textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{value}</p>
      <p className="convene-muted" style={{ margin: 0, fontSize: 12 }}>
        {label}
      </p>
    </div>
  )
}
