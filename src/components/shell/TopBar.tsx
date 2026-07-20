import type { ReactNode } from 'react'
import { useRouter } from '@tanstack/react-router'
import { HStack } from '@astryxdesign/core/HStack'
import { Heading } from '@astryxdesign/core/Heading'
import { Icon } from '@astryxdesign/core/Icon'
import { IconButton } from '@astryxdesign/core/IconButton'
import { MobileNavToggle } from '@astryxdesign/core/MobileNav'
import { StackItem } from '@astryxdesign/core/Stack'
import { useHasMobileNav } from '#/components/shell/AppFrame'

type TopBarProps = {
  title: string
  showBack?: boolean
  leading?: ReactNode
  trailing?: ReactNode
}

export function TopBar({ title, showBack = false, leading, trailing }: TopBarProps) {
  const router = useRouter()
  const hasMobileNav = useHasMobileNav()

  return (
    <HStack gap={2} vAlign="center" paddingBlock={2} width="100%">
      {hasMobileNav ? <MobileNavToggle label="Open navigation" /> : null}
      {leading}
      {showBack ? (
        <IconButton
          label="Back"
          icon={<Icon icon="chevronLeft" size="sm" />}
          variant="ghost"
          size="sm"
          onClick={() => router.history.back()}
        />
      ) : null}
      <StackItem size="fill">
        <Heading level={2}>{title}</Heading>
      </StackItem>
      {trailing}
    </HStack>
  )
}
