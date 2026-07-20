import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { TopBar } from '#/components/shell/TopBar'
import { PageStack, PageToolbar } from '#/components/ui/PageStack'
import { PullToRefresh } from '#/components/ui/PullToRefresh'
import { RefreshButton } from '#/components/ui/RefreshButton'
import { queryKeys } from '#/lib/query/keys'
import { ProcurementList } from '#/features/finance/ProcurementList'
import { BillList } from '#/features/finance/BillList'
import { BillFormSheet } from '#/features/finance/BillFormSheet'

type FinanceSearch = { tab: 'procurements' | 'bills'; q: string }

export const Route = createFileRoute('/_authenticated/finance/')({
  validateSearch: (search: Record<string, unknown>): FinanceSearch => ({
    tab: search.tab === 'bills' ? 'bills' : 'procurements',
    q: typeof search.q === 'string' ? search.q : '',
  }),
  component: FinancePage,
})

function FinancePage() {
  const { tab, q } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [createOpen, setCreateOpen] = useState(false)

  return (
    <>
      <TopBar title="Finance" trailing={<RefreshButton queryKey={queryKeys.finance.all} />} />
      <PullToRefresh queryKeys={[queryKeys.finance.all]}>
        <PageStack>
          <SegmentedControl
            label="Finance view"
            value={tab}
            onChange={(value) =>
              void navigate({
                search: (prev) => ({ ...prev, tab: value as FinanceSearch['tab'] }),
              })
            }
            layout="fill"
          >
            <SegmentedControlItem value="procurements" label="Procurements" />
            <SegmentedControlItem value="bills" label="Bills" />
          </SegmentedControl>
          <PageToolbar>
            <div style={{ flex: '1 1 200px', minWidth: 0 }}>
              <TextInput
                label="Search"
                isLabelHidden
                value={q}
                onChange={(value) => void navigate({ search: (prev) => ({ ...prev, q: value }) })}
                placeholder={tab === 'procurements' ? 'Search procurements…' : 'Search bills…'}
                startIcon="search"
                hasClear
              />
            </div>
            {tab === 'bills' ? (
              <Button label="New bill" variant="primary" onClick={() => setCreateOpen(true)} />
            ) : null}
          </PageToolbar>
          {tab === 'procurements' ? <ProcurementList query={q} /> : <BillList query={q} />}
        </PageStack>
      </PullToRefresh>
      <BillFormSheet open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  )
}
