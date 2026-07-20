import type { ReactNode } from 'react'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { VStack } from '@astryxdesign/core/VStack'

type BottomSheetProps = {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

/** Sheet/modal wrapper — Astryx Dialog (fullscreen on small content budgets). */
export function BottomSheet({ open, title, onClose, children }: BottomSheetProps) {
  return (
    <Dialog
      isOpen={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
      purpose="form"
      variant="standard"
      width={480}
      maxHeight="90vh"
    >
      <DialogHeader title={title} onOpenChange={(isOpen) => !isOpen && onClose()} />
      <VStack gap={4} padding={4} isScrollable>
        {children}
      </VStack>
    </Dialog>
  )
}
