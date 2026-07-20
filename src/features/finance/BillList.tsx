import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { StatusCapsule, toneForFinance } from '#/components/ui/StatusCapsule'
import { EmptyState } from '#/components/ui/EmptyState'
import { useBills } from '#/lib/query/hooks'
import { formatINR } from '#/lib/money'

type BillListProps = {
  query: string
}

export function BillList({ query }: BillListProps) {
  const { data: bills = [] } = useBills()
  const normalized = query.trim().toLowerCase()
  const filtered = bills.filter(
    (bill) =>
      normalized.length === 0 ||
      bill.billNumber.toLowerCase().includes(normalized) ||
      bill.vendorName.toLowerCase().includes(normalized),
  )

  if (filtered.length === 0) {
    return <EmptyState title="No bills found" />
  }

  return (
    <InsetGroup>
      {filtered.map((bill) => (
        <InsetRow
          key={bill.id}
          to="/finance/bills/$id"
          params={{ id: bill.id }}
          title={bill.billNumber}
          subtitle={`${bill.vendorName} · ${formatINR(bill.amount.paise)}`}
          trailing={<StatusCapsule label={bill.status} tone={toneForFinance(bill.status)} />}
        />
      ))}
    </InsetGroup>
  )
}
