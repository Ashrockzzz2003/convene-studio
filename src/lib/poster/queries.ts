import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addOptionalReviewers,
  addPosterComment,
  approvePoster,
  cancelPoster,
  createPoster,
  getPoster,
  type ListPosterFilters,
  listPosters,
  listPosterVersions,
  rejectPoster,
  removeOptionalReviewer,
  searchPosterPeople,
  submitPoster,
  updatePoster,
  uploadArtwork,
} from "@/lib/poster/api";
import type { ArtworkUpload, PosterDraft } from "@/lib/poster/types";

export const posterKeys = {
  all: ["poster"] as const,
  lists: () => [...posterKeys.all, "list"] as const,
  list: (filters: ListPosterFilters) => [...posterKeys.lists(), filters] as const,
  detail: (id: string) => [...posterKeys.all, "detail", id] as const,
  versions: (id: string) => [...posterKeys.all, "versions", id] as const,
};

export const postersQuery = (filters: ListPosterFilters = {}) => ({
  queryKey: posterKeys.list(filters),
  queryFn: ({ signal }: { signal?: AbortSignal }) => listPosters(filters, signal),
});

export const posterQuery = (id: string) => ({
  queryKey: posterKeys.detail(id),
  queryFn: ({ signal }: { signal?: AbortSignal }) => getPoster(id, signal),
});

export const posterVersionsQuery = (id: string) => ({
  queryKey: posterKeys.versions(id),
  queryFn: ({ signal }: { signal?: AbortSignal }) => listPosterVersions(id, signal),
});

export function usePosters(filters: ListPosterFilters = {}, enabled = true) {
  return useQuery({ ...postersQuery(filters), enabled });
}

export function usePoster(id: string, enabled = true) {
  return useQuery({ ...posterQuery(id), enabled: !!id && enabled });
}

export function usePosterVersions(id: string, enabled = false) {
  return useQuery({ ...posterVersionsQuery(id), enabled: !!id && enabled });
}

export function usePosterPeople(q: string, enabled = false) {
  return useQuery({
    queryKey: [...posterKeys.all, "people", q],
    queryFn: ({ signal }: { signal?: AbortSignal }) => searchPosterPeople(q, signal),
    enabled,
    staleTime: 30_000,
  });
}

function useInvalidatePoster() {
  const queryClient = useQueryClient();
  return (id?: string) => {
    const tasks = [queryClient.invalidateQueries({ queryKey: posterKeys.lists() })];
    if (id) {
      tasks.push(queryClient.invalidateQueries({ queryKey: posterKeys.detail(id) }));
      tasks.push(queryClient.invalidateQueries({ queryKey: posterKeys.versions(id) }));
    }
    return Promise.all(tasks);
  };
}

export function useCreatePoster() {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: (draft: PosterDraft) => createPoster(draft),
    onSuccess: (poster) => invalidate(poster.id),
  });
}

export function useUpdatePoster(id: string) {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: (draft: Partial<PosterDraft>) => updatePoster(id, draft),
    onSuccess: () => invalidate(id),
  });
}

export function useSubmitPoster(id: string) {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: () => submitPoster(id),
    onSuccess: () => invalidate(id),
  });
}

export function useApprovePoster(id: string) {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: () => approvePoster(id),
    onSuccess: () => invalidate(id),
  });
}

export function useRejectPoster(id: string) {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: (reason: string) => rejectPoster(id, reason),
    onSuccess: () => invalidate(id),
  });
}

export function useCancelPoster(id: string) {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: () => cancelPoster(id),
    onSuccess: () => invalidate(id),
  });
}

export function useAddPosterComment(id: string) {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: (body: string) => addPosterComment(id, body),
    onSuccess: () => invalidate(id),
  });
}

export function useUploadArtwork(id: string) {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: (draft: ArtworkUpload) => uploadArtwork(id, draft),
    onSuccess: () => invalidate(id),
  });
}

export function useAddOptionalReviewers(id: string) {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: (userIds: string[]) => addOptionalReviewers(id, userIds),
    onSuccess: () => invalidate(id),
  });
}

export function useRemoveOptionalReviewer(id: string) {
  const invalidate = useInvalidatePoster();
  return useMutation({
    mutationFn: (userId: string) => removeOptionalReviewer(id, userId),
    onSuccess: () => invalidate(id),
  });
}
