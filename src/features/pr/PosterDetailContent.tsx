import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@astryxdesign/core/Button'
import { TextArea } from '@astryxdesign/core/TextArea'
import { EntityHeader, ProgressRail, SectionHeader } from '#/components/ui/FilterChipBar'
import { InsetGroup, InsetRow } from '#/components/ui/InsetRow'
import { EmptyState } from '#/components/ui/EmptyState'
import { StatusCapsule, toneForPoster } from '#/components/ui/StatusCapsule'
import { usePoster, usePosterComments, usePosterMutations, usePosterTimeline } from '#/lib/query/hooks'
import { PosterCommentForm } from '#/features/pr/PosterCommentForm'
import { canTransitionPosterStatus } from '#/lib/services/types'
import { formatDateTime } from '#/lib/format'

const STEPS = ['Draft', 'In Review', 'Approved']
const STEP_INDEX: Record<string, number> = {
  DRAFT: 0,
  IN_REVIEW: 1,
  APPROVED: 2,
  REJECTED: 1,
  CANCELLED: 0,
}

type PosterDetailContentProps = {
  posterId: string
}

export function PosterDetailContent({ posterId }: PosterDetailContentProps) {
  const { data: poster, isLoading } = usePoster(posterId)
  const { data: comments = [] } = usePosterComments(posterId)
  const { data: timeline = [] } = usePosterTimeline(posterId)
  const { submit, approve, reject, cancel } = usePosterMutations()
  const [rejectReason, setRejectReason] = useState('')
  const [rejecting, setRejecting] = useState(false)

  if (isLoading || !poster) {
    return <EmptyState title="Loading poster…" />
  }

  const canSubmit = canTransitionPosterStatus(poster.status, 'IN_REVIEW')
  const canApprove = canTransitionPosterStatus(poster.status, 'APPROVED')
  const canReject = canTransitionPosterStatus(poster.status, 'REJECTED')
  const canCancel = canTransitionPosterStatus(poster.status, 'CANCELLED')

  return (
    <div className="convene-page">
      <EntityHeader
        title={poster.title}
        subtitle={`${poster.venue.name}${poster.event ? ` · ${poster.event.name}` : ''}`}
        status={<StatusCapsule label={poster.status} tone={toneForPoster(poster.status)} />}
      />
      <ProgressRail steps={STEPS} currentIndex={STEP_INDEX[poster.status] ?? 0} />
      <div className="convene-stack">
        {poster.details ? (
          <p className="convene-muted" style={{ margin: 0 }}>
            {poster.details}
          </p>
        ) : null}
        {poster.rejectionReason ? (
          <p style={{ color: 'var(--convene-red)', fontSize: 13, margin: 0 }}>
            Rejected: {poster.rejectionReason}
          </p>
        ) : null}

        <div className="convene-actions">
          {canSubmit ? (
            <Button
              label={poster.status === 'REJECTED' ? 'Resubmit' : 'Submit for review'}
              variant="primary"
              isLoading={submit.isPending}
              clickAction={() => submit.mutateAsync(posterId).then(() => undefined)}
            />
          ) : null}
          {canApprove ? (
            <Button
              label="Approve"
              variant="primary"
              isLoading={approve.isPending}
              clickAction={() => approve.mutateAsync(posterId).then(() => undefined)}
            />
          ) : null}
          {canReject ? (
            <Button label="Reject" variant="destructive" onClick={() => setRejecting((v) => !v)} />
          ) : null}
          {canCancel ? (
            <Button
              label="Cancel"
              variant="ghost"
              isLoading={cancel.isPending}
              clickAction={() => cancel.mutateAsync(posterId).then(() => undefined)}
            />
          ) : null}
        </div>

        {rejecting ? (
          <div className="convene-stack">
            <TextArea
              label="Rejection reason"
              value={rejectReason}
              onChange={setRejectReason}
              rows={2}
            />
            <Button
              label="Confirm reject"
              variant="destructive"
              isLoading={reject.isPending}
              clickAction={() =>
                reject
                  .mutateAsync({ id: posterId, reason: rejectReason })
                  .then(() => setRejecting(false))
              }
            />
          </div>
        ) : null}

        <Link
          to="/status/$targetType/$targetId"
          params={{ targetType: 'poster', targetId: posterId }}
          className="convene-link"
        >
          Status updates
        </Link>

        <SectionHeader title="Comments" />
        <PosterCommentForm posterId={posterId} />
        {comments.length === 0 ? (
          <EmptyState title="No comments yet" />
        ) : (
          <InsetGroup>
            {comments.map((item) => (
              <InsetRow
                key={item.id}
                title={item.message}
                subtitle={`${item.authorName} · v${item.version} · ${formatDateTime(item.createdAt)}`}
              />
            ))}
          </InsetGroup>
        )}

        <SectionHeader title="Timeline" />
        {timeline.length === 0 ? (
          <EmptyState title="No activity yet" />
        ) : (
          <InsetGroup>
            {timeline.map((entry) => (
              <InsetRow
                key={entry.id}
                title={entry.message}
                subtitle={`${entry.actorName} · ${formatDateTime(entry.occurredAt)}`}
              />
            ))}
          </InsetGroup>
        )}
      </div>
    </div>
  )
}
