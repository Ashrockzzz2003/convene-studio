import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { TextArea } from '@astryxdesign/core/TextArea'
import { usePosterMutations } from '#/lib/query/hooks'

type PosterCommentFormProps = {
  posterId: string
}

export function PosterCommentForm({ posterId }: PosterCommentFormProps) {
  const [message, setMessage] = useState('')
  const { comment } = usePosterMutations()

  return (
    <div className="convene-stack">
      <TextArea
        label="Add a comment"
        isLabelHidden
        value={message}
        onChange={setMessage}
        placeholder="Add a comment…"
        rows={2}
      />
      <Button
        label="Post comment"
        variant="secondary"
        isDisabled={!message.trim()}
        isLoading={comment.isPending}
        clickAction={() => comment.mutateAsync({ id: posterId, body: message }).then(() => setMessage(''))}
      />
    </div>
  )
}
