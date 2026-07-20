import type { ReactNode } from 'react'
import { EmptyState as AstryxEmptyState } from '@astryxdesign/core/EmptyState'

type EmptyStateProps = {
  title: string
  message?: string
  action?: ReactNode
}

export function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <AstryxEmptyState title={title} description={message} actions={action ?? undefined} />
  )
}
