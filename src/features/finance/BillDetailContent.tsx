import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { EntityHeader } from '#/components/ui/FilterChipBar'
import { EmptyState } from '#/components/ui/EmptyState'
import { StatusCapsule, toneForFinance } from '#/components/ui/StatusCapsule'
import { useBills, useFinanceMutations } from '#/lib/query/hooks'
import { BillFormSheet } from '#/features/finance/BillFormSheet'
import { formatDate } from '#/lib/format'
import { formatINR } from '#/lib/money'

type BillDetailContentProps = {
  billId: string
}

export function BillDetailContent({ billId }: BillDetailContentProps) {
  const { data: bills = [] } = useBills()
  const { cancelBill } = useFinanceMutations()
  const [editOpen, setEditOpen] = useState(false)

  const bill = bills.find((item) => item.id === billId)
  if (!bill) {
    return <EmptyState title="Loading bill…" />
  }

  return (
    <>
      <EntityHeader
        title={bill.billNumber}
        subtitle={bill.vendorName}
        status={<StatusCapsule label={bill.status} tone={toneForFinance(bill.status)} />}
      />
      <div className="convene-page-pad convene-stack">
        <div className="convene-card">
          <p style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 700 }}>
            {formatINR(bill.amount.paise)}
          </p>
          <p className="convene-muted" style={{ margin: 0 }}>
            Issued {formatDate(bill.issuedOn)} · Due {formatDate(bill.dueOn)}
          </p>
        </div>
        {bill.notes ? (
          <p className="convene-muted" style={{ margin: 0 }}>
            {bill.notes}
          </p>
        ) : null}
        <div style={{ display: 'flex', gap: 8 }}>
          <Button label="Edit" variant="secondary" onClick={() => setEditOpen(true)} />
          {bill.status !== 'cancelled' ? (
            <Button
              label="Cancel bill"
              variant="destructive"
              isLoading={cancelBill.isPending}
              clickAction={() => cancelBill.mutateAsync(billId).then(() => undefined)}
            />
          ) : null}
        </div>
      </div>
      <BillFormSheet open={editOpen} editing={bill} onClose={() => setEditOpen(false)} />
    </>
  )
}
