import type { ReactNode } from 'react'
import { VStack } from '@astryxdesign/core/VStack'
import { HStack } from '@astryxdesign/core/HStack'

type PageStackProps = {
  children: ReactNode
  gap?: 2 | 3 | 4 | 5 | 6
}

/** Standard page body spacing inside AppShell. */
export function PageStack({ children, gap = 4 }: PageStackProps) {
  return (
    <VStack gap={gap} width="100%">
      {children}
    </VStack>
  )
}

type PageToolbarProps = {
  children: ReactNode
}

export function PageToolbar({ children }: PageToolbarProps) {
  return (
    <HStack gap={2} wrap="wrap" width="100%">
      {children}
    </HStack>
  )
}
