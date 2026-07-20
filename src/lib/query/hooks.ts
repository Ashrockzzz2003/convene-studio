import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '#/lib/query/keys'
import { newId } from '#/lib/services/delay'
import {
  login,
  verifyLoginOTP,
  resendOTP,
  recover,
  resetPassword,
  fetchSampleVenues,
  fetchVenues,
  fetchUpcomingEvents,
  fetchVenueDetail,
  fetchVenueEvents,
  fetchSampleEvents,
  fetchEvents,
  fetchEventDetail,
  fetchEntries,
  fetchRegisteredAttendees,
  addAdHocEntry,
  addRegisteredEntries,
  updateEntry,
  removeEntry,
  listMembers,
  saveMember,
  deleteMember,
  assignments,
  saveAssignment,
  deleteAssignment,
  fetchTransportTasks,
  fetchTransportTask,
  submitCabRequest,
  createAndAllotCab,
  assignFleet,
  cancelRequest,
  completeRequest,
  fetchTransportNotifications,
  sendTransportNotification,
  fetchPools,
  fetchPool,
  fetchMyStatus,
  submitRequest,
  createRoom,
  updateRoom,
  deleteRoom,
  assignRoom,
  unassign,
  fetchProcurements,
  fetchBills,
  setProcurementStatus,
  addFinanceComment,
  createBill,
  updateBill,
  cancelBill,
  fetchPosters,
  fetchPoster,
  fetchVenueRefs,
  fetchEventRefs,
  createPoster,
  updatePoster,
  submitForReview,
  approvePoster,
  rejectPoster,
  cancelPoster,
  fetchPosterComments,
  addPosterComment,
  fetchPosterTimeline,
  listStatusUpdates,
  createStatusUpdate,
  updateStatusUpdate,
  deleteStatusUpdate,
  sentNotifications,
  sendNotification,
} from '#/lib/services'
import type {
  AuthChallenge,
  EventEntryDraft,
  StaffMember,
  StaffCategory,
  StaffAssignment,
  StaffAssignmentTarget,
  RequestCabBody,
  CreateAndAllotCabBody,
  TransportFleetAssignment,
  SendTransportNotificationBody,
  AccommodationRoomDraft,
  RoomAllotmentDraft,
  AccommodationRequestDraft,
  BillDraft,
  PosterDraft,
  StatusTarget,
  StatusUpdateCategory,
  StatusUpdateEntry,
  NotificationDraft,
  NotificationScope,
  FinanceWorkflowStatus,
} from '#/lib/services/types'
import { sessionActions, requireUser } from '#/lib/session'

export function useLoginMutation() {
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      login(email, password),
    onSuccess: (result) => {
      if (result.kind === 'authenticated') sessionActions.setUser(result.user)
      else sessionActions.setPendingOTP(result.challenge)
    },
  })
}

export function useVerifyOTPMutation() {
  return useMutation({
    mutationFn: ({ challenge, code }: { challenge: AuthChallenge; code: string }) =>
      verifyLoginOTP(challenge, code),
    onSuccess: (user) => sessionActions.setUser(user),
  })
}

export function useResendOTPMutation() {
  return useMutation({
    mutationFn: (challenge: AuthChallenge) => resendOTP(challenge),
    onSuccess: (challenge) => sessionActions.setPendingOTP(challenge),
  })
}

export function useRecoverMutation() {
  return useMutation({
    mutationFn: (email: string) => recover(email),
    onSuccess: (challenge) => sessionActions.setPendingRecovery(challenge),
  })
}

export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: (args: { challenge: AuthChallenge; code: string; newPassword: string }) =>
      resetPassword(args.challenge, args.code, args.newPassword),
  })
}

export function useSampleVenues(limit = 6) {
  return useQuery({
    queryKey: queryKeys.venues.sample(limit),
    queryFn: () => fetchSampleVenues(limit),
  })
}

export function useVenues() {
  return useQuery({
    queryKey: queryKeys.venues.list(),
    queryFn: () => fetchVenues(),
  })
}

export function useUpcomingEvents() {
  return useQuery({
    queryKey: queryKeys.venues.upcomingEvents(),
    queryFn: () => fetchUpcomingEvents(),
  })
}

export function useVenueDetail(venueId: string) {
  return useQuery({
    queryKey: queryKeys.venues.detail(venueId),
    queryFn: () => fetchVenueDetail(venueId),
    enabled: Boolean(venueId),
  })
}

export function useVenueEvents(venueId: string) {
  return useQuery({
    queryKey: queryKeys.venues.events(venueId),
    queryFn: () => fetchVenueEvents(venueId),
    enabled: Boolean(venueId),
  })
}

export function useSampleEvents(limit = 6) {
  return useQuery({
    queryKey: queryKeys.events.sample(limit),
    queryFn: () => fetchSampleEvents(limit),
  })
}

export function useEvents() {
  return useQuery({
    queryKey: queryKeys.events.list(),
    queryFn: () => fetchEvents(),
  })
}

export function useEventDetail(eventId: string) {
  return useQuery({
    queryKey: queryKeys.events.detail(eventId),
    queryFn: () => fetchEventDetail(eventId),
    enabled: Boolean(eventId),
  })
}

export function useEventEntries(eventId: string) {
  return useQuery({
    queryKey: queryKeys.events.entries(eventId),
    queryFn: () => fetchEntries(eventId),
    enabled: Boolean(eventId),
  })
}

export function useRegisteredAttendees(eventId: string) {
  return useQuery({
    queryKey: queryKeys.events.registeredAttendees(eventId),
    queryFn: () => fetchRegisteredAttendees(eventId),
    enabled: Boolean(eventId),
  })
}

export function useEntryMutations(eventId: string) {
  const qc = useQueryClient()
  const invalidate = () =>
    void qc.invalidateQueries({ queryKey: queryKeys.events.entries(eventId) })
  const actor = () => requireUser().email

  return {
    addAdHoc: useMutation({
      mutationFn: (draft: EventEntryDraft) => addAdHocEntry(eventId, draft, actor()),
      onSuccess: invalidate,
    }),
    addRegistered: useMutation({
      mutationFn: (args: { attendeeIds: string[]; gateNote?: string }) =>
        addRegisteredEntries(eventId, args.attendeeIds, args.gateNote, actor()),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ entryId, draft }: { entryId: string; draft: EventEntryDraft }) =>
        updateEntry(entryId, eventId, draft),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (entryId: string) => removeEntry(entryId, eventId),
      onSuccess: invalidate,
    }),
  }
}

export function useStaffMembers(query?: string, category?: StaffCategory) {
  return useQuery({
    queryKey: queryKeys.staff.members(query, category),
    queryFn: () => listMembers(query, category),
  })
}

export function useStaffMutations() {
  const qc = useQueryClient()
  return {
    save: useMutation({
      mutationFn: (member: StaffMember) => saveMember(member),
      onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.staff.all }),
    }),
    remove: useMutation({
      mutationFn: (id: string) => deleteMember(id),
      onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.staff.all }),
    }),
  }
}

export function useStaffAssignments(target: StaffAssignmentTarget) {
  return useQuery({
    queryKey: queryKeys.staff.assignments(target.kind, target.id),
    queryFn: () => assignments(target),
  })
}

export function useAssignmentMutations(target: StaffAssignmentTarget) {
  const qc = useQueryClient()
  const invalidate = () =>
    void qc.invalidateQueries({ queryKey: queryKeys.staff.assignments(target.kind, target.id) })
  return {
    save: useMutation({
      mutationFn: (assignment: StaffAssignment) => saveAssignment(assignment),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (id: string) => deleteAssignment(id),
      onSuccess: invalidate,
    }),
  }
}

export function useTransportTasks() {
  return useQuery({
    queryKey: queryKeys.transport.tasks(),
    queryFn: () => fetchTransportTasks(),
  })
}

export function useTransportTask(taskId: string) {
  return useQuery({
    queryKey: queryKeys.transport.task(taskId),
    queryFn: () => fetchTransportTask(taskId),
    enabled: Boolean(taskId),
  })
}

export function useTransportMutations() {
  const qc = useQueryClient()
  const invalidate = () => void qc.invalidateQueries({ queryKey: queryKeys.transport.all })
  return {
    book: useMutation({
      mutationFn: (body: RequestCabBody) => submitCabRequest(body, requireUser().id),
      onSuccess: invalidate,
    }),
    createAndAllot: useMutation({
      mutationFn: (body: CreateAndAllotCabBody) => createAndAllotCab(body),
      onSuccess: invalidate,
    }),
    assign: useMutation({
      mutationFn: (args: { taskId: string; assignment: TransportFleetAssignment }) =>
        assignFleet(args.taskId, args.assignment),
      onSuccess: invalidate,
    }),
    cancel: useMutation({
      mutationFn: (taskId: string) => cancelRequest(taskId),
      onSuccess: invalidate,
    }),
    complete: useMutation({
      mutationFn: (taskId: string) => completeRequest(taskId),
      onSuccess: invalidate,
    }),
  }
}

export function useTransportNotifications(taskId: string) {
  return useQuery({
    queryKey: queryKeys.transport.notifications(taskId),
    queryFn: () => fetchTransportNotifications(taskId),
    enabled: Boolean(taskId),
  })
}

export function useSendTransportNotify() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: SendTransportNotificationBody) => sendTransportNotification(body),
    onSuccess: (_d, body) =>
      void qc.invalidateQueries({ queryKey: queryKeys.transport.notifications(body.taskId) }),
  })
}

export function usePools() {
  return useQuery({
    queryKey: queryKeys.accommodation.pools(),
    queryFn: () => fetchPools(),
  })
}

export function usePool(poolId: string) {
  return useQuery({
    queryKey: queryKeys.accommodation.pool(poolId),
    queryFn: () => fetchPool(poolId),
    enabled: Boolean(poolId),
  })
}

export function useMyStay(userId: string) {
  return useQuery({
    queryKey: queryKeys.accommodation.myStatus(userId),
    queryFn: () => fetchMyStatus(userId),
    enabled: Boolean(userId),
  })
}

export function useStayMutations() {
  const qc = useQueryClient()
  const invalidate = () => void qc.invalidateQueries({ queryKey: queryKeys.accommodation.all })
  return {
    request: useMutation({
      mutationFn: (draft: AccommodationRequestDraft) =>
        submitRequest(draft, requireUser().id),
      onSuccess: invalidate,
    }),
    createRoom: useMutation({
      mutationFn: (args: { poolId: string; draft: AccommodationRoomDraft }) =>
        createRoom(args.poolId, args.draft),
      onSuccess: invalidate,
    }),
    updateRoom: useMutation({
      mutationFn: (args: { roomId: string; poolId: string; draft: AccommodationRoomDraft }) =>
        updateRoom(args.roomId, args.poolId, args.draft),
      onSuccess: invalidate,
    }),
    deleteRoom: useMutation({
      mutationFn: (args: { roomId: string; poolId: string }) =>
        deleteRoom(args.roomId, args.poolId),
      onSuccess: invalidate,
    }),
    assign: useMutation({
      mutationFn: (args: { roomId: string; poolId: string; draft: RoomAllotmentDraft }) =>
        assignRoom(args.roomId, args.poolId, args.draft),
      onSuccess: invalidate,
    }),
    unassign: useMutation({
      mutationFn: (args: { allotmentId: string; roomId: string; poolId: string }) =>
        unassign(args.allotmentId, args.roomId, args.poolId),
      onSuccess: invalidate,
    }),
  }
}

export function useProcurements() {
  return useQuery({
    queryKey: queryKeys.finance.procurements(),
    queryFn: () => fetchProcurements(),
  })
}

export function useBills() {
  return useQuery({
    queryKey: queryKeys.finance.bills(),
    queryFn: () => fetchBills(),
  })
}

export function useFinanceMutations() {
  const qc = useQueryClient()
  const invalidate = () => void qc.invalidateQueries({ queryKey: queryKeys.finance.all })
  return {
    setStatus: useMutation({
      mutationFn: (args: { id: string; status: FinanceWorkflowStatus }) =>
        setProcurementStatus(args.id, args.status),
      onSuccess: invalidate,
    }),
    addComment: useMutation({
      mutationFn: (args: { id: string; body: string }) =>
        addFinanceComment(args.id, args.body, requireUser().email),
      onSuccess: invalidate,
    }),
    createBill: useMutation({
      mutationFn: (draft: BillDraft) => createBill(draft),
      onSuccess: invalidate,
    }),
    updateBill: useMutation({
      mutationFn: (args: { id: string; draft: BillDraft }) => updateBill(args.id, args.draft),
      onSuccess: invalidate,
    }),
    cancelBill: useMutation({
      mutationFn: (id: string) => cancelBill(id),
      onSuccess: invalidate,
    }),
  }
}

export function usePosters() {
  return useQuery({
    queryKey: queryKeys.posters.list(),
    queryFn: () => fetchPosters(),
  })
}

export function usePoster(posterId: string) {
  return useQuery({
    queryKey: queryKeys.posters.detail(posterId),
    queryFn: () => fetchPoster(posterId),
    enabled: Boolean(posterId),
  })
}

export function usePosterVenueRefs() {
  return useQuery({
    queryKey: queryKeys.posters.venueRefs(),
    queryFn: () => fetchVenueRefs(),
  })
}

export function usePosterEventRefs(venueId: string) {
  return useQuery({
    queryKey: queryKeys.posters.eventRefs(venueId),
    queryFn: () => fetchEventRefs(venueId),
    enabled: Boolean(venueId),
  })
}

export function usePosterComments(posterId: string) {
  return useQuery({
    queryKey: queryKeys.posters.comments(posterId),
    queryFn: () => fetchPosterComments(posterId),
    enabled: Boolean(posterId),
  })
}

export function usePosterTimeline(posterId: string) {
  return useQuery({
    queryKey: queryKeys.posters.timeline(posterId),
    queryFn: () => fetchPosterTimeline(posterId),
    enabled: Boolean(posterId),
  })
}

export function usePosterMutations() {
  const qc = useQueryClient()
  const invalidate = () => void qc.invalidateQueries({ queryKey: queryKeys.posters.all })
  const actor = () => requireUser().email
  return {
    create: useMutation({
      mutationFn: (draft: PosterDraft) => createPoster(draft, actor()),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: (args: { id: string; draft: PosterDraft }) =>
        updatePoster(args.id, args.draft, actor()),
      onSuccess: invalidate,
    }),
    submit: useMutation({
      mutationFn: (id: string) => submitForReview(id, actor()),
      onSuccess: invalidate,
    }),
    approve: useMutation({
      mutationFn: (id: string) => approvePoster(id, actor()),
      onSuccess: invalidate,
    }),
    reject: useMutation({
      mutationFn: (args: { id: string; reason?: string }) =>
        rejectPoster(args.id, args.reason ?? 'Rejected', actor()),
      onSuccess: invalidate,
    }),
    cancel: useMutation({
      mutationFn: (id: string) => cancelPoster(id, actor()),
      onSuccess: invalidate,
    }),
    comment: useMutation({
      mutationFn: (args: { id: string; body: string }) =>
        addPosterComment(args.id, args.body, actor()),
      onSuccess: invalidate,
    }),
  }
}

export function useStatusUpdates(target: StatusTarget) {
  return useQuery({
    queryKey: queryKeys.statusUpdates.list(target),
    queryFn: () => listStatusUpdates(target),
  })
}

export function useStatusMutations(target: StatusTarget) {
  const qc = useQueryClient()
  const invalidate = () =>
    void qc.invalidateQueries({ queryKey: queryKeys.statusUpdates.list(target) })
  return {
    create: useMutation({
      mutationFn: (input: { message: string; category: StatusUpdateCategory }) => {
        const entry: StatusUpdateEntry = {
          id: newId(),
          target,
          message: input.message,
          category: input.category,
          source: 'MANUAL',
          authorName: requireUser().email,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
        return createStatusUpdate(entry)
      },
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: (entry: StatusUpdateEntry) => updateStatusUpdate(entry),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (id: string) => deleteStatusUpdate(id, target),
      onSuccess: invalidate,
    }),
  }
}

export function useNotifyHistory(scope: NotificationScope) {
  return useQuery({
    queryKey: queryKeys.notify.sent(scope.kind, scope.id),
    queryFn: () => sentNotifications(scope),
  })
}

export function useSendNotify() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: { draft: NotificationDraft; scope: NotificationScope }) =>
      sendNotification(args.draft, args.scope, requireUser().email),
    onSuccess: (_d, args) =>
      void qc.invalidateQueries({
        queryKey: queryKeys.notify.sent(args.scope.kind, args.scope.id),
      }),
  })
}
