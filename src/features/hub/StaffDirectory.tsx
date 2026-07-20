import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { StatusCapsule } from '#/components/ui/StatusCapsule'
import { EmptyState } from '#/components/ui/EmptyState'
import { FilterChipBar } from '#/components/ui/FilterChipBar'
import { useStaffMembers } from '#/lib/query/hooks'
import { StaffMemberSheet } from '#/features/hub/StaffMemberSheet'
import type { StaffCategory, StaffMember } from '#/lib/services/types'

const CATEGORY_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'COLLEGE_STAFF', label: 'College staff' },
  { value: 'STUDENT', label: 'Student' },
  { value: 'OTHER', label: 'Other' },
]

export function StaffDirectory() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('ALL')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<StaffMember | undefined>(undefined)

  const { data: staff = [] } = useStaffMembers(
    query,
    category === 'ALL' ? undefined : (category as StaffCategory),
  )

  return (
    <div className="convene-stack" style={{ paddingBottom: 16 }}>
      <div className="convene-page-pad" style={{ paddingBottom: 0 }}>
        <TextInput
          label="Search staff"
          isLabelHidden
          value={query}
          onChange={setQuery}
          placeholder="Search by name or email…"
          startIcon="search"
          hasClear
        />
      </div>
      <FilterChipBar options={CATEGORY_FILTERS} value={category} onChange={setCategory} />
      <div className="convene-page-pad" style={{ paddingTop: 0 }}>
        <Button
          label="Add staff member"
          variant="primary"
          onClick={() => {
            setEditing(undefined)
            setSheetOpen(true)
          }}
        />
      </div>
      <div className="convene-page-pad" style={{ paddingTop: 0 }}>
        {staff.length === 0 ? (
          <EmptyState title="No staff found" />
        ) : (
          <InsetGroup>
            {staff.map((member) => (
              <InsetRow
                key={member.id}
                title={member.name}
                subtitle={member.email}
                trailing={
                  member.isAvailable ? undefined : <StatusCapsule label="Unavailable" tone="gray" />
                }
                onClick={() => {
                  setEditing(member)
                  setSheetOpen(true)
                }}
              />
            ))}
          </InsetGroup>
        )}
      </div>
      <StaffMemberSheet open={sheetOpen} editing={editing} onClose={() => setSheetOpen(false)} />
    </div>
  )
}
