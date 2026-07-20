export { mockDelay, ago, fromNow, toISO, fromISO, newId, nilIfBlank, trim } from './delay.js';
export * from './types.js';
export * from './mockVenueCatalog.js';
export * from './mockHubOperations.js';
export * from './mockPosterSeed.js';

export { mockAuthService, login, verifyLoginOTP, resendOTP, recover, resetPassword } from './authService.js';
export { AuthError } from './types.js';

export {
  mockVenueService,
  VenueServiceError,
  fetchSampleVenues,
  fetchVenues,
  fetchUpcomingEvents,
  fetchVenueDetail,
  fetchVenueStaff,
  fetchVenueFinance,
  fetchVenueStatusUpdates,
  fetchVenueEvents,
} from './venueService.js';

export {
  mockEventService,
  EventServiceError,
  fetchSampleEvents,
  fetchEvents,
  fetchEventDetail,
  fetchEventStatusUpdates,
  fetchEntries,
  fetchRegisteredAttendees,
  addAdHocEntry,
  addRegisteredEntries,
  updateEntry,
  removeEntry,
} from './eventService.js';

export {
  mockTransportService,
  TransportServiceError,
  fetchMyCabRequests,
  submitCabRequest,
  fetchTransportTasks,
  fetchTransportTask,
  assignFleet,
  createAndAllotCab,
  cancelRequest,
  completeRequest,
  fetchTransportNotifications,
  sendTransportNotification,
} from './transportService.js';

export { mockCabService, CabServiceError } from './cabService.js';

export {
  mockAccommodationService,
  AccommodationServiceError,
  fetchPools,
  fetchPool,
  createRoom,
  updateRoom,
  deleteRoom,
  assignRoom,
  unassign,
  fetchMyStatus,
  submitRequest,
} from './accommodationService.js';

export {
  mockFinanceService,
  FinanceServiceError,
  fetchProcurements,
  fetchBills,
  setProcurementStatus,
  addComment as addFinanceComment,
  editComment as editFinanceComment,
  removeComment as removeFinanceComment,
  createBill,
  updateBill,
  cancelBill,
} from './financeService.js';

export {
  mockPosterService,
  PosterServiceError,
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
  fetchComments as fetchPosterComments,
  addComment as addPosterComment,
  fetchTimeline as fetchPosterTimeline,
} from './posterService.js';

export {
  mockStaffService,
  StaffServiceError,
  listMembers,
  member,
  saveMember,
  deleteMember,
  assignments,
  saveAssignment,
  deleteAssignment,
} from './staffService.js';

export {
  mockStatusUpdateService,
  StatusUpdateServiceError,
  listStatusUpdates,
  createStatusUpdate,
  updateStatusUpdate,
  deleteStatusUpdate,
} from './statusUpdateService.js';

export {
  mockNotifyService,
  NotifyServiceError,
  sentNotifications,
  sendNotification,
} from './notifyService.js';
