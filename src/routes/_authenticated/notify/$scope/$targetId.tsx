import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { SectionHeader } from '#/components/ui/FilterChipBar'
import { NotifyComposeForm } from '#/features/notify/NotifyComposeForm'
import { NotifyHistoryList } from '#/features/notify/NotifyHistoryList'
import type { NotificationScope } from '#/lib/services/types'

export const Route = createFileRoute('/_authenticated/notify/$scope/$targetId')({
  component: NotifyPage,
})

function NotifyPage() {
  const { scope: scopeKind, targetId } = Route.useParams()
  const scope = { kind: scopeKind, id: targetId } as NotificationScope

  return (
    <>
      <TopBar title="Notify" showBack />
      <div className="convene-page-pad convene-stack">
        <NotifyComposeForm scope={scope} />
        <SectionHeader title="Sent history" />
        <NotifyHistoryList scope={scope} />
      </div>
    </>
  )
}
