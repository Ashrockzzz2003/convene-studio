import { useForm } from '@tanstack/react-form'
import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Selector } from '@astryxdesign/core/Selector'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { DateInput } from '@astryxdesign/core/DateInput'
import { BottomSheet } from '#/components/ui/BottomSheet'
import { toISODate } from '#/lib/isoDate'
import { useFinanceMutations, useProcurements } from '#/lib/query/hooks'
import type { BillDraft, BillStatus, FinanceBill } from '#/lib/services/types'

const STATUS_OPTIONS: { value: BillStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'paid', label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
]

type BillFormSheetProps = {
  open: boolean
  editing?: FinanceBill
  onClose: () => void
}

function isoDate(date?: Date): string {
  return (date ?? new Date()).toISOString().slice(0, 10)
}

export function BillFormSheet({ open, editing, onClose }: BillFormSheetProps) {
  const { createBill, updateBill } = useFinanceMutations()
  const { data: procurements = [] } = useProcurements()
  const pending = editing ? updateBill.isPending : createBill.isPending

  const form = useForm({
    defaultValues: {
      procurementID: editing?.procurementID ?? '',
      billNumber: editing?.billNumber ?? '',
      vendorName: editing?.vendorName ?? '',
      amountRupees: editing ? editing.amount.paise / 100 : 0,
      issuedOn: isoDate(editing?.issuedOn),
      dueOn: isoDate(editing?.dueOn),
      status: editing?.status ?? ('draft' as BillStatus),
      notes: editing?.notes ?? '',
    },
    onSubmit: async ({ value }) => {
      const draft: BillDraft = {
        procurementID: value.procurementID || undefined,
        billNumber: value.billNumber,
        vendorName: value.vendorName,
        amount: { paise: Math.round(value.amountRupees * 100) },
        issuedOn: new Date(value.issuedOn),
        dueOn: new Date(value.dueOn),
        status: value.status,
        notes: value.notes,
      }
      if (editing) {
        await updateBill.mutateAsync({ id: editing.id, draft })
      } else {
        await createBill.mutateAsync(draft)
      }
      form.reset()
      onClose()
    },
  })

  return (
    <BottomSheet open={open} title={editing ? 'Edit bill' : 'New bill'} onClose={onClose}>
      <form
        className="convene-stack"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="billNumber">
          {(field) => (
            <TextInput
              label="Bill number"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
              hasAutoFocus
            />
          )}
        </form.Field>
        <form.Field name="vendorName">
          {(field) => (
            <TextInput
              label="Vendor"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="amountRupees">
          {(field) => (
            <NumberInput
              label="Amount (INR)"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              min={0}
              units="₹"
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="procurementID">
          {(field) => (
            <Selector
              label="Linked procurement"
              value={field.state.value}
              onChange={(value) => field.handleChange(value ?? '')}
              options={procurements.map((item) => ({ value: item.id, label: item.title }))}
              hasClear
              isOptional
            />
          )}
        </form.Field>
        <form.Field name="issuedOn">
          {(field) => (
            <DateInput
              label="Issued on"
              value={toISODate(field.state.value)}
              onChange={(value) => field.handleChange(value ?? '')}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="dueOn">
          {(field) => (
            <DateInput
              label="Due on"
              value={toISODate(field.state.value)}
              onChange={(value) => field.handleChange(value ?? '')}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="status">
          {(field) => (
            <Selector
              label="Status"
              value={field.state.value}
              onChange={(value) => field.handleChange(value as BillStatus)}
              options={STATUS_OPTIONS}
              isRequired
            />
          )}
        </form.Field>
        <form.Field name="notes">
          {(field) => (
            <TextArea
              label="Notes"
              value={field.state.value}
              onChange={(value) => field.handleChange(value)}
              isOptional
              rows={2}
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              label={editing ? 'Save changes' : 'Create bill'}
              variant="primary"
              size="lg"
              isLoading={isSubmitting || pending}
              isDisabled={!canSubmit}
            />
          )}
        </form.Subscribe>
      </form>
    </BottomSheet>
  )
}
