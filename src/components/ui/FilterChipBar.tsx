import type { ReactNode } from 'react'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Card } from '@astryxdesign/core/Card'
import { StackItem } from '@astryxdesign/core/Stack'
import { Button } from '@astryxdesign/core/Button'

type FilterChipBarProps = {
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
  label?: string
}

/** Filters via SegmentedControl (≤5) or scrollable button row (more). */
export function FilterChipBar({
  options,
  value,
  onChange,
  label = 'Filter',
}: FilterChipBarProps) {
  if (options.length <= 5) {
    return (
      <SegmentedControl
        label={label}
        value={value}
        onChange={onChange}
        size="sm"
        layout="fill"
      >
        {options.map((opt) => (
          <SegmentedControlItem key={opt.value} value={opt.value} label={opt.label} />
        ))}
      </SegmentedControl>
    )
  }

  return (
    <HStack gap={2} wrap="wrap">
      {options.map((opt) => (
        <Button
          key={opt.value}
          label={opt.label}
          size="sm"
          variant={opt.value === value ? 'primary' : 'secondary'}
          onClick={() => onChange(opt.value)}
        />
      ))}
    </HStack>
  )
}

type SectionHeaderProps = {
  title: string
  action?: ReactNode
}

export function SectionHeader({ title, action }: SectionHeaderProps) {
  return (
    <HStack gap={3} vAlign="center" width="100%">
      <StackItem size="fill">
        <Heading level={3}>{title}</Heading>
      </StackItem>
      {action}
    </HStack>
  )
}

type EntityHeaderProps = {
  title: string
  subtitle?: string
  status?: ReactNode
}

export function EntityHeader({ title, subtitle, status }: EntityHeaderProps) {
  return (
    <Card padding={4} variant="default">
      <HStack gap={3} vAlign="start" width="100%">
        <StackItem size="fill">
          <VStack gap={1}>
            <Heading level={2}>{title}</Heading>
            {subtitle ? (
              <Text type="supporting" display="block">
                {subtitle}
              </Text>
            ) : null}
          </VStack>
        </StackItem>
        {status}
      </HStack>
    </Card>
  )
}

type ProgressRailProps = {
  steps: string[]
  currentIndex: number
}

export function ProgressRail({ steps, currentIndex }: ProgressRailProps) {
  return (
    <HStack gap={2} width="100%">
      {steps.map((step, i) => (
        <StackItem key={step} size="fill">
          <VStack gap={1} hAlign="center">
            <div
              style={{
                height: 6,
                width: '100%',
                borderRadius: 999,
                background:
                  i <= currentIndex ? 'var(--color-accent, #1A73E8)' : 'var(--color-border, #e3e8ef)',
              }}
            />
            <Text
              type="supporting"
              size="4xs"
              color={i <= currentIndex ? 'accent' : 'secondary'}
              weight={i <= currentIndex ? 'semibold' : 'normal'}
            >
              {step}
            </Text>
          </VStack>
        </StackItem>
      ))}
    </HStack>
  )
}
