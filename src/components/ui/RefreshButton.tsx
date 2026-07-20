import { IconButton } from '@astryxdesign/core/IconButton'
import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useState } from 'react'

type RefreshButtonProps = {
  queryKey?: readonly unknown[]
  label?: string
}

export function RefreshButton({ queryKey, label = 'Refresh' }: RefreshButtonProps) {
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)

  return (
    <IconButton
      label={label}
      icon={<RefreshCw size={18} />}
      variant="ghost"
      size="sm"
      isLoading={busy}
      onClick={() => {
        setBusy(true)
        void (queryKey
          ? qc.invalidateQueries({ queryKey: [...queryKey] })
          : qc.invalidateQueries()
        ).finally(() => setBusy(false))
      }}
    />
  )
}
