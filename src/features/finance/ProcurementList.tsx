import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { StatusCapsule, toneForFinance } from '#/components/ui/StatusCapsule'
import { EmptyState } from '#/components/ui/EmptyState'
import { useProcurements } from '#/lib/query/hooks'
import { formatINR } from '#/lib/money'

type ProcurementListProps = {
  query: string
}

export function ProcurementList({ query }: ProcurementListProps) {
  const { data: procurements = [] } = useProcurements()
  const normalized = query.trim().toLowerCase()
  const filtered = procurements.filter(
    (item) =>
      normalized.length === 0 ||
      item.title.toLowerCase().includes(normalized) ||
      item.vendorName.toLowerCase().includes(normalized),
  )

  if (filtered.length === 0) {
    return <EmptyState title="No procurements found" />
  }

  return (
    <InsetGroup>
      {filtered.map((item) => (
        <InsetRow
          key={item.id}
          to="/finance/procurements/$id"
          params={{ id: item.id }}
          title={item.title}
          subtitle={`${item.vendorName} · ${formatINR(item.amount.paise)}`}
          trailing={<StatusCapsule label={item.status} tone={toneForFinance(item.status)} />}
        />
      ))}
    </InsetGroup>
  )
}
