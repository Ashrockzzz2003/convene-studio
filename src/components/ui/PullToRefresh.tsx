import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState, type ReactNode } from 'react'

type PullToRefreshProps = {
  children: ReactNode
  queryKeys?: readonly (readonly unknown[])[]
  /** When omitted, invalidates all queries */
}

/**
 * Lightweight pull-to-refresh for mobile list screens.
 * Pull down past threshold at scroll top to invalidate React Query caches.
 */
export function PullToRefresh({ children, queryKeys }: PullToRefreshProps) {
  const qc = useQueryClient()
  const startY = useRef<number | null>(null)
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      if (queryKeys?.length) {
        await Promise.all(
          queryKeys.map((key) => qc.invalidateQueries({ queryKey: [...key] })),
        )
      } else {
        await qc.invalidateQueries()
      }
    } finally {
      setRefreshing(false)
      setPull(0)
    }
  }, [qc, queryKeys])

  return (
    <div
      ref={containerRef}
      onTouchStart={(e) => {
        const el = containerRef.current
        if (!el || el.scrollTop > 0) {
          startY.current = null
          return
        }
        startY.current = e.touches[0]?.clientY ?? null
      }}
      onTouchMove={(e) => {
        if (startY.current == null || refreshing) return
        const y = e.touches[0]?.clientY ?? startY.current
        const delta = Math.max(0, Math.min(72, y - startY.current))
        setPull(delta)
      }}
      onTouchEnd={() => {
        if (pull > 56) void refresh()
        else setPull(0)
        startY.current = null
      }}
    >
      <div
        style={{
          height: refreshing ? 36 : pull,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          transition: refreshing || pull === 0 ? 'height 160ms ease' : undefined,
          color: '#1A73E8',
          fontSize: 12,
          fontWeight: 600,
        }}
        aria-live="polite"
      >
        {refreshing ? 'Refreshing…' : pull > 56 ? 'Release to refresh' : pull > 8 ? 'Pull to refresh' : null}
      </div>
      {children}
    </div>
  )
}
