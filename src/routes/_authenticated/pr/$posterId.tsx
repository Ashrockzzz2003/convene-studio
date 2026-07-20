import { createFileRoute } from '@tanstack/react-router'
import { TopBar } from '#/components/shell/TopBar'
import { PosterDetailContent } from '#/features/pr/PosterDetailContent'

export const Route = createFileRoute('/_authenticated/pr/$posterId')({
  component: PosterDetailPage,
})

function PosterDetailPage() {
  const { posterId } = Route.useParams()

  return (
    <>
      <TopBar title="Poster" showBack />
      <PosterDetailContent posterId={posterId} />
    </>
  )
}
