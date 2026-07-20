import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { TextArea } from '@astryxdesign/core/TextArea'
import { EntityHeader, SectionHeader } from '#/components/ui/FilterChipBar'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { StatusCapsule, toneForFinance } from '#/components/ui/StatusCapsule'
import { useBills, useFinanceMutations, useProcurements } from '#/lib/query/hooks'
import { formatDateTime } from '#/lib/format'
import { formatINR } from '#/lib/money'

type ProcurementDetailContentProps = {
  procurementId: string
}

export function ProcurementDetailContent({ procurementId }: ProcurementDetailContentProps) {
  const { data: procurements = [] } = useProcurements()
  const { data: bills = [] } = useBills()
  const { setStatus, addComment } = useFinanceMutations()
  const [comment, setComment] = useState('')

  const procurement = procurements.find((item) => item.id === procurementId)
  if (!procurement) {
    return <EmptyState title="Loading procurement…" />
  }

  const linkedBills = bills.filter((bill) => procurement.linkedBillIDs.includes(bill.id))

  return (
    <>
      <EntityHeader
        title={procurement.title}
        subtitle={`${procurement.vendorName} · ${formatINR(procurement.amount.paise)}`}
        status={<StatusCapsule label={procurement.status} tone={toneForFinance(procurement.status)} />}
      />
      <div className="convene-page-pad convene-stack">
        <p className="convene-muted" style={{ margin: 0 }}>
          {procurement.purpose}
        </p>

        {procurement.status === 'pendingApproval' ? (
          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              label="Approve"
              variant="primary"
              isLoading={setStatus.isPending}
              clickAction={() =>
                setStatus.mutateAsync({ id: procurementId, status: 'approved' }).then(() => undefined)
              }
            />
            <Button
              label="Reject"
              variant="destructive"
              isLoading={setStatus.isPending}
              clickAction={() =>
                setStatus.mutateAsync({ id: procurementId, status: 'rejected' }).then(() => undefined)
              }
            />
          </div>
        ) : null}

        <Link
          to="/status/$targetType/$targetId"
          params={{ targetType: 'procurement', targetId: procurementId }}
          className="convene-link"
        >
          Status updates
        </Link>

        <SectionHeader title="Linked bills" />
        {linkedBills.length === 0 ? (
          <EmptyState title="No bills linked yet" />
        ) : (
          <InsetGroup>
            {linkedBills.map((bill) => (
              <InsetRow
                key={bill.id}
                to="/finance/bills/$id"
                params={{ id: bill.id }}
                title={bill.billNumber}
                subtitle={formatINR(bill.amount.paise)}
              />
            ))}
          </InsetGroup>
        )}

        <SectionHeader title="Comments" />
        <div className="convene-stack">
          <TextArea
            label="Add a comment"
            isLabelHidden
            value={comment}
            onChange={setComment}
            placeholder="Add a comment…"
            rows={2}
          />
          <Button
            label="Post comment"
            variant="secondary"
            isDisabled={!comment.trim()}
            isLoading={addComment.isPending}
            clickAction={() =>
              addComment.mutateAsync({ id: procurementId, body: comment }).then(() => setComment(''))
            }
          />
        </div>
        {procurement.comments.length === 0 ? (
          <EmptyState title="No comments yet" />
        ) : (
          <InsetGroup>
            {procurement.comments.map((item) => (
              <InsetRow
                key={item.id}
                title={item.body}
                subtitle={`${item.authorName} · ${formatDateTime(item.createdAt)}`}
              />
            ))}
          </InsetGroup>
        )}
      </div>
    </>
  )
}
