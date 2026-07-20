import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { List, ListItem } from '@astryxdesign/core/List'

type InsetRowProps = {
  title: string
  subtitle?: string
  trailing?: ReactNode
  to?: string
  params?: Record<string, string>
  search?: Record<string, unknown>
  onClick?: () => void
}

function resolvePath(to: string, params?: Record<string, string>) {
  if (!params) return to
  return Object.entries(params).reduce((path, [key, value]) => path.replace(`$${key}`, value), to)
}

export function InsetRow({ title, subtitle, trailing, to, params, search, onClick }: InsetRowProps) {
  const navigate = useNavigate()

  const handleNavigate =
    to || onClick
      ? () => {
          if (onClick) {
            onClick()
            return
          }
          if (!to) return
          const path = resolvePath(to, params)
          void navigate({ to: path, search: search as never })
        }
      : undefined

  return (
    <ListItem
      label={title}
      description={subtitle}
      endContent={trailing}
      onClick={handleNavigate}
    />
  )
}

type InsetGroupProps = {
  children: ReactNode
}

export function InsetGroup({ children }: InsetGroupProps) {
  return (
    <List density="balanced" hasDividers>
      {children}
    </List>
  )
}
