/** Compatibility alias — transport API surface lives in transportService.ts */
export {
  TransportServiceError,
  TransportServiceError as CabServiceError,
  mockTransportService,
  mockTransportService as mockCabService,
  fetchMyCabRequests,
  submitCabRequest,
  fetchTransportTasks,
  fetchTransportTask,
  assignFleet,
  createAndAllotCab,
  cancelRequest,
  completeRequest,
  fetchTransportNotifications as fetchNotifications,
  sendTransportNotification as sendNotification,
} from './transportService.js';
