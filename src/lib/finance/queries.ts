import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addComment,
  approveBill,
  approveProcurement,
  cancelProcurement,
  createProcurement,
  deleteBill,
  dispatchProcurement,
  getBill,
  getProcurement,
  getProcurementSummary,
  listBillVersions,
  listProcurements,
  undispatchProcurement,
  rejectBill,
  rejectProcurement,
  replaceBillFile,
  submitBill,
  submitProcurement,
  updateBill,
  updateProcurement,
  uploadBill,
} from "@/lib/finance/api";
import type {
  BillFileReplaceDraft,
  BillUploadDraft,
  Procurement,
  ProcurementDraft,
  SubmitDraft,
} from "@/lib/finance/types";

export const financeKeys = {
  all: ["finance"] as const,
  list: () => [...financeKeys.all, "list"] as const,
  summary: () => [...financeKeys.all, "summary"] as const,
  detail: (id: string) => [...financeKeys.all, "detail", id] as const,
  bill: (id: string) => [...financeKeys.all, "bill", id] as const,
  billVersions: (id: string) => [...financeKeys.all, "bill-versions", id] as const,
};

export const financeListQuery = () =>
  queryOptions({
    queryKey: financeKeys.list(),
    queryFn: ({ signal }) => listProcurements(signal),
  });

export const financeDetailQuery = (id: string) =>
  queryOptions({
    queryKey: financeKeys.detail(id),
    queryFn: ({ signal }) => getProcurement(id, signal),
  });

export const billDetailQuery = (id: string) =>
  queryOptions({
    queryKey: financeKeys.bill(id),
    queryFn: ({ signal }) => getBill(id, signal),
  });

export const billVersionsQuery = (id: string) =>
  queryOptions({
    queryKey: financeKeys.billVersions(id),
    queryFn: ({ signal }) => listBillVersions(id, signal),
  });

export const financeSummaryQuery = () =>
  queryOptions({
    queryKey: financeKeys.summary(),
    queryFn: ({ signal }) => getProcurementSummary(signal),
  });

export function useFinanceList(enabled = true) {
  return useQuery({ ...financeListQuery(), enabled });
}

export function useProcurementSummary(enabled = true) {
  return useQuery({ ...financeSummaryQuery(), enabled });
}

export function useProcurement(id: string, enabled = true) {
  return useQuery({ ...financeDetailQuery(id), enabled });
}

export function useBill(id: string, enabled = true) {
  return useQuery({ ...billDetailQuery(id), enabled });
}

export function useBillVersions(id: string, enabled = false) {
  return useQuery({ ...billVersionsQuery(id), enabled: !!id && enabled });
}

function useInvalidateFinance() {
  const queryClient = useQueryClient();
  return (procurement?: Procurement | null, billId?: string) => {
    const tasks = [
      queryClient.invalidateQueries({ queryKey: financeKeys.list() }),
      queryClient.invalidateQueries({ queryKey: financeKeys.summary() }),
    ];
    if (procurement?.id) {
      queryClient.setQueryData(financeKeys.detail(procurement.id), procurement);
      tasks.push(queryClient.invalidateQueries({ queryKey: financeKeys.detail(procurement.id) }));
    }
    if (billId) {
      tasks.push(queryClient.invalidateQueries({ queryKey: financeKeys.bill(billId) }));
      tasks.push(queryClient.invalidateQueries({ queryKey: financeKeys.billVersions(billId) }));
    }
    return Promise.all(tasks);
  };
}

export function useCreateProcurement() {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (draft: ProcurementDraft) => createProcurement(draft),
    onSuccess: (item) => invalidate(item),
  });
}

export function useUpdateProcurement(id: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (draft: Partial<ProcurementDraft>) => updateProcurement(id, draft),
    onSuccess: (item) => invalidate(item),
  });
}

export function useSubmitProcurement(id: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (draft?: SubmitDraft) => submitProcurement(id, draft),
    onSuccess: (item) => invalidate(item),
  });
}

export function useApproveProcurement(id: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: () => approveProcurement(id),
    onSuccess: (item) => invalidate(item),
  });
}

export function useRejectProcurement(id: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (reason: string) => rejectProcurement(id, reason),
    onSuccess: (item) => invalidate(item),
  });
}

export function useCancelProcurement(id: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: () => cancelProcurement(id),
    onSuccess: (item) => invalidate(item),
  });
}

export function useDispatchProcurement(id: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (amountCents: number) => dispatchProcurement(id, amountCents),
    onSuccess: (item) => invalidate(item),
  });
}

export function useUndispatchProcurement(id: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (amountCents: number) => undispatchProcurement(id, amountCents),
    onSuccess: (item) => invalidate(item),
  });
}

export function useAddComment(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => addComment(id, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: financeKeys.detail(id) }),
  });
}

export function useUploadBill(procurementId: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (draft: BillUploadDraft) => uploadBill(procurementId, draft),
    onSuccess: async (bill) => {
      const procurement = await getProcurement(procurementId);
      return invalidate(procurement, bill.id);
    },
  });
}

export function useReplaceBillFile(billId: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (draft: BillFileReplaceDraft) => replaceBillFile(billId, draft),
    onSuccess: async (bill) => {
      const procurement = await getProcurement(bill.procurement_id);
      return invalidate(procurement, bill.id);
    },
  });
}

export function useUpdateBill(billId: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (amountCents: number) => updateBill(billId, amountCents),
    onSuccess: async (bill) => {
      const procurement = await getProcurement(bill.procurement_id);
      return invalidate(procurement, bill.id);
    },
  });
}

export function useSubmitBill(billId: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (draft?: SubmitDraft) => submitBill(billId, draft),
    onSuccess: async (bill) => {
      const procurement = await getProcurement(bill.procurement_id);
      return invalidate(procurement, bill.id);
    },
  });
}

export function useApproveBill(billId: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: () => approveBill(billId),
    onSuccess: async (bill) => {
      const procurement = await getProcurement(bill.procurement_id);
      return invalidate(procurement, bill.id);
    },
  });
}

export function useRejectBill(billId: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (reason: string) => rejectBill(billId, reason),
    onSuccess: async (bill) => {
      const procurement = await getProcurement(bill.procurement_id);
      return invalidate(procurement, bill.id);
    },
  });
}

export function useDeleteBill(billId: string, procurementId: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: () => deleteBill(billId),
    onSuccess: async () => {
      const procurement = await getProcurement(procurementId);
      return invalidate(procurement, billId);
    },
  });
}
