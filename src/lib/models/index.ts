/**
 * Domain models — re-export runtime types from services (aligned with iOS mocks).
 * Prefer importing from `#/lib/models` in UI/features.
 */
export type * from '../services/types'
export {
  AuthError,
  statusTargetEquals,
  staffAssignmentTargetEquals,
  notificationScopeEquals,
  canTransitionPosterStatus,
  isTransportStatusActive,
  isFleetRecorded,
  fleetMetaFromAssignment,
  POSTER_STATUS_TRANSITIONS,
  ACCOMMODATION_MOCK_IDS,
} from '../services/types'
