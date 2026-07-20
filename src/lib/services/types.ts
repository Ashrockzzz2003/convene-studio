// Stub domain types mirroring iOS models — align with #/lib/models when added.

export type Vertical =
  | 'HALL'
  | 'TRANSPORT'
  | 'PR'
  | 'DESIGN'
  | 'FINANCE'
  | 'FOOD'
  | 'SPONSOR'
  | 'MISC'
  | 'ALL';

export type StaffAllotmentStatus =
  | 'UPCOMING'
  | 'ONGOING'
  | 'COMPLETED'
  | 'AT_RISK'
  | 'DANGER';

export type StatusUpdateCategory = 'INFO' | 'WARNING' | 'BLOCKER' | 'GENERAL';

export type StatusUpdateSource = 'MANUAL' | 'AI_GENERATED';

export type StatusTarget =
  | { kind: 'venue'; id: string }
  | { kind: 'event'; id: string }
  | { kind: 'transport'; id: string }
  | { kind: 'procurement'; id: string }
  | { kind: 'bill'; id: string }
  | { kind: 'accommodationPool'; id: string }
  | { kind: 'accommodationRoom'; id: string }
  | { kind: 'poster'; id: string }
  | { kind: 'staffAssignment'; id: string };

export function statusTargetEquals(a: StatusTarget, b: StatusTarget): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export interface StatusUpdateEntry {
  id: string;
  target: StatusTarget;
  message: string;
  category: StatusUpdateCategory;
  source: StatusUpdateSource;
  authorName?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface User {
  id: string;
  email: string;
  displayName?: string;
}

export type AuthChallengePurpose = 'firstLogin' | 'passwordReset';

export interface AuthChallenge {
  id: string;
  email: string;
  expiresAt: Date;
  purpose: AuthChallengePurpose;
}

export type AuthLoginResult =
  | { kind: 'authenticated'; user: User }
  | { kind: 'requiresOTP'; challenge: AuthChallenge };

export type AuthErrorCode =
  | 'invalidCredentials'
  | 'invalidOTP'
  | 'expiredOTP'
  | 'passwordMismatch'
  | 'network'
  | 'unknown';

export class AuthError extends Error {
  constructor(public readonly code: AuthErrorCode) {
    super(code);
    this.name = 'AuthError';
  }
}

export interface VenueStatusUpdate {
  id: string;
  venueId: string;
  message: string;
  category: StatusUpdateCategory;
  createdAt: Date;
}

export interface Venue {
  id: string;
  name: string;
  description?: string;
  venueType?: Vertical;
  isHidden: boolean;
  createdAt: Date;
  updatedAt: Date;
  latestStatusUpdate?: VenueStatusUpdate;
  itemCount: number;
  financeItemCount: number;
  designItemCount: number;
}

export interface VenueEvent {
  id: string;
  venueId: string;
  name: string;
  description?: string;
  startTime?: Date;
  endTime?: Date;
  speakerCount: number;
  statusSummary: string;
}

export interface HubEventItem {
  event: VenueEvent;
  venueName: string;
}

export interface StaffAllotment {
  id: string;
  venueId: string;
  title: string;
  description?: string;
  type: Vertical;
  status: StaffAllotmentStatus;
  assigneeName?: string;
  startTime?: Date;
  endTime?: Date;
}

export interface ProcurementItem {
  id: string;
  venueId: string;
  title: string;
  amountPaise: number;
  type: Vertical;
  isApproved: boolean;
}

export interface DesignAsset {
  id: string;
  venueId: string;
  title: string;
  posterType: string;
  isApproved: boolean;
}

export interface VenueDetail {
  venue: Venue;
  statusUpdatesSummary: string;
  events: VenueEvent[];
  staffAllotments: StaffAllotment[];
  procurements: ProcurementItem[];
  designAssets: DesignAsset[];
}

export interface EventDetailPayload {
  event: VenueEvent;
  venue: Venue;
}

export type EventEntryKind = 'REGISTERED' | 'AD_HOC';

export interface RegisteredAttendee {
  id: string;
  eventId: string;
  name: string;
  email: string;
  organization?: string;
}

export interface EventEntry {
  id: string;
  eventId: string;
  kind: EventEntryKind;
  registeredAttendeeId?: string;
  attendeeName: string;
  email?: string;
  organization?: string;
  gateNote?: string;
  enteredBy: string;
  enteredAt: Date;
  updatedAt: Date;
}

export interface EventEntryDraft {
  attendeeName: string;
  email: string;
  organization: string;
  gateNote: string;
}

export type TransportRequestStatus = 'NEW' | 'ALLOTTED' | 'DONE' | 'CANCELLED';

export type TransportNotifyAudience = 'END_USER' | 'INVOLVED';

export type TransportPickupLocation = 'AIRPORT' | 'RAILWAY_STATION' | 'GOOGLE_MAPS_URL';

export type TransportCarType = 'AMRITA' | 'RED_TAXI' | 'OTHER';

export interface SelfServeCabRequestMeta {
  kind: string;
  requesterUserId: string;
  pickupLocation: TransportPickupLocation;
  expectedTimeOfArrival: string;
  mapsUrl?: string;
  notes?: string;
}

export interface TransportFleetMeta {
  requestedBy: string;
  regNo: string;
  driverName: string;
  driverContact: string;
  carModel: string;
  carType: TransportCarType;
  expectedTimeOfArrival: string;
  pickupLocation: TransportPickupLocation;
  mapsUrl?: string;
}

export interface RequestCabBody {
  pickupLocation: TransportPickupLocation;
  expectedTimeOfArrival: string;
  mapsUrl?: string;
  notes?: string;
  forUserId?: string;
}

export interface TransportFleetAssignment {
  requestedBy: string;
  regNo: string;
  driverName: string;
  driverContact: string;
  carModel: string;
  carType: TransportCarType;
  expectedTimeOfArrival: string;
  pickupLocation: TransportPickupLocation;
  mapsUrl?: string;
}

export interface CreateAndAllotCabBody {
  guestName: string;
  notes?: string;
  assignment: TransportFleetAssignment;
}

export interface StaffAllotmentTask {
  id: string;
  title: string;
  desc?: string;
  statusUpdatesSummary: string;
  vertical: Vertical;
  isOffline: boolean;
  startTime?: Date;
  endTime?: Date;
  selfServeMeta?: SelfServeCabRequestMeta;
  fleetMeta?: TransportFleetMeta;
  status?: StaffAllotmentStatus;
  assigneeUserId?: string;
  createdAt: Date;
  updatedAt: Date;
  transportStatus: TransportRequestStatus;
  cancellationReason?: string;
}

export interface CabUserRequest {
  task: StaffAllotmentTask;
  pickupAssigned: boolean;
  assigneeUserId?: string;
  expectedPickupAt?: Date;
  isExpectedPickupTimePast: boolean;
}

export interface TransportNotification {
  id: string;
  taskId: string;
  audience: TransportNotifyAudience;
  message: string;
  sentBy: string;
  sentAt: Date;
}

export interface SendTransportNotificationBody {
  taskId: string;
  audience: TransportNotifyAudience;
  message: string;
}

export type AccommodationRoomType = 'Single' | 'Twin' | 'Triple' | 'Dormitory' | 'Suite';

export type AccommodationPoolStatus = 'Ready' | 'Filling fast' | 'Full' | 'Needs attention';

export interface AccommodationGuest {
  id: string;
  name: string;
  email: string;
  phone?: string;
}

export interface RoomAllotment {
  id: string;
  guest: AccommodationGuest;
  allottedAt: Date;
  notes?: string;
}

export interface AccommodationRoom {
  id: string;
  number: string;
  floor: string;
  type: AccommodationRoomType;
  capacity: number;
  notes: string;
  allotments: RoomAllotment[];
}

export interface AccommodationPool {
  id: string;
  name: string;
  location: string;
  status: AccommodationPoolStatus;
  latestStatus: string;
  updatedAt: Date;
  rooms: AccommodationRoom[];
}

export interface AccommodationRoomDraft {
  number: string;
  floor: string;
  type: AccommodationRoomType;
  capacity: number;
  notes: string;
}

export interface RoomAllotmentDraft {
  guestName: string;
  email: string;
  phone: string;
  notes: string;
}

export interface AccommodationRequestDraft {
  requestFor: 'Myself' | 'On behalf';
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  preferredType: AccommodationRoomType;
  checkIn: Date;
  checkOut: Date;
  notes: string;
}

export type SelfAccommodationState = 'Not requested' | 'Request pending' | 'Room allotted';

export interface SelfAccommodationStatus {
  state: SelfAccommodationState;
  poolName?: string;
  roomNumber?: string;
  checkIn?: Date;
  checkOut?: Date;
  updatedAt: Date;
}

export interface Money {
  paise: number;
}

export type FinanceWorkflowStatus =
  | 'draft'
  | 'pendingApproval'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export type BillStatus = 'draft' | 'submitted' | 'paid' | 'cancelled';

export interface FinanceComment {
  id: string;
  authorName: string;
  body: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface FinanceTimelineEvent {
  id: string;
  title: string;
  detail?: string;
  occurredAt: Date;
}

export interface FinanceProcurement {
  id: string;
  title: string;
  purpose: string;
  category: string;
  venueName: string;
  requestedBy: string;
  vendorName: string;
  amount: Money;
  neededBy: Date;
  status: FinanceWorkflowStatus;
  comments: FinanceComment[];
  timeline: FinanceTimelineEvent[];
  linkedBillIDs: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface FinanceBill {
  id: string;
  procurementID?: string;
  billNumber: string;
  vendorName: string;
  amount: Money;
  issuedOn: Date;
  dueOn: Date;
  status: BillStatus;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BillDraft {
  procurementID?: string;
  billNumber: string;
  vendorName: string;
  amount: Money;
  issuedOn: Date;
  dueOn: Date;
  status: BillStatus;
  notes: string;
}

export type PosterStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type PosterType =
  | 'BANNER'
  | 'FLEX'
  | 'STANDEE'
  | 'BACKDROP'
  | 'DIGITAL_DISPLAY'
  | 'SOCIAL_MEDIA'
  | 'BADGE';

export interface PosterVenueRef {
  id: string;
  name: string;
  venueType?: Vertical;
}

export interface PosterEventRef {
  id: string;
  venueId: string;
  name: string;
  startTime?: Date;
}

export type PosterAttachmentKind = 'IMAGE' | 'PDF' | 'VECTOR';

export interface PosterAttachment {
  id: string;
  fileName: string;
  kind: PosterAttachmentKind;
  fileSizeBytes: number;
  pixelWidth?: number;
  pixelHeight?: number;
  version: number;
  uploadedBy: string;
  uploadedAt: Date;
}

export interface Poster {
  id: string;
  title: string;
  details?: string;
  posterType: PosterType;
  status: PosterStatus;
  venue: PosterVenueRef;
  event?: PosterEventRef;
  currentVersion: number;
  attachments: PosterAttachment[];
  requestedBy: string;
  assignedDesigner?: string;
  dueDate?: Date;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PosterDraft {
  title: string;
  details?: string;
  posterType: PosterType;
  venueId: string;
  eventId?: string;
  assignedDesigner?: string;
  dueDate?: Date;
}

export interface PosterComment {
  id: string;
  posterId: string;
  version: number;
  authorName: string;
  message: string;
  createdAt: Date;
}

export type PosterTimelineEventKind =
  | 'CREATED'
  | 'EDITED'
  | 'VERSION_UPLOADED'
  | 'STATUS_CHANGED'
  | 'COMMENT_ADDED';

export interface PosterTimelineEntry {
  id: string;
  posterId: string;
  kind: PosterTimelineEventKind;
  message: string;
  actorName: string;
  occurredAt: Date;
}

export type StaffCategory = 'COLLEGE_STAFF' | 'STUDENT' | 'OTHER';

export type StaffAssignmentTarget =
  | { kind: 'venue'; id: string }
  | { kind: 'event'; id: string };

export function staffAssignmentTargetEquals(
  a: StaffAssignmentTarget,
  b: StaffAssignmentTarget,
): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  category: StaffCategory;
  verticals: Vertical[];
  isAvailable: boolean;
}

export interface StaffAssignment {
  id: string;
  staffID: string;
  target: StaffAssignmentTarget;
  role: string;
  startTime?: Date;
  endTime?: Date;
  status: StaffAllotmentStatus;
}

export type NotificationScope =
  | { kind: 'venue'; id: string }
  | { kind: 'event'; id: string }
  | { kind: 'transport'; id: string };

export function notificationScopeEquals(a: NotificationScope, b: NotificationScope): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export interface NotificationDraft {
  subject: string;
  message: string;
  to: string[];
  cc: string[];
  notifyEndUser: boolean;
}

export interface SentNotificationRecord {
  id: string;
  scope: NotificationScope;
  subject: string;
  message: string;
  to: string[];
  cc: string[];
  sentAt: Date;
  senderName: string;
}

export interface OperationalStatus {
  id: string;
  message: string;
  source: 'AI summary' | 'Manual update';
  createdAt: Date;
}

export const POSTER_STATUS_TRANSITIONS: Record<PosterStatus, PosterStatus[]> = {
  DRAFT: ['IN_REVIEW', 'CANCELLED'],
  IN_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
  REJECTED: ['IN_REVIEW', 'CANCELLED'],
  APPROVED: [],
  CANCELLED: [],
};

export function canTransitionPosterStatus(from: PosterStatus, to: PosterStatus): boolean {
  return POSTER_STATUS_TRANSITIONS[from].includes(to);
}

export function isTransportStatusActive(status: TransportRequestStatus): boolean {
  return status === 'NEW' || status === 'ALLOTTED';
}

export function isFleetRecorded(meta?: TransportFleetMeta): boolean {
  if (!meta) return false;
  const eta = Date.parse(meta.expectedTimeOfArrival);
  return (
    meta.requestedBy.trim().length > 0 &&
    meta.regNo.trim().length > 0 &&
    meta.driverName.trim().length > 0 &&
    meta.driverContact.trim().length > 0 &&
    meta.carModel.trim().length > 0 &&
    !Number.isNaN(eta)
  );
}

export function fleetMetaFromAssignment(assignment: TransportFleetAssignment): TransportFleetMeta {
  return {
    requestedBy: assignment.requestedBy,
    regNo: assignment.regNo,
    driverName: assignment.driverName,
    driverContact: assignment.driverContact,
    carModel: assignment.carModel,
    carType: assignment.carType,
    expectedTimeOfArrival: assignment.expectedTimeOfArrival,
    pickupLocation: assignment.pickupLocation,
    mapsUrl: assignment.mapsUrl,
  };
}

export const ACCOMMODATION_MOCK_IDS = {
  currentUser: 'AC000001-0000-4000-8000-000000000001',
  northPool: 'AC100001-0000-4000-8000-000000000001',
  gardenPool: 'AC100002-0000-4000-8000-000000000002',
  room101: 'AC200001-0000-4000-8000-000000000001',
  room102: 'AC200002-0000-4000-8000-000000000002',
  room201: 'AC200003-0000-4000-8000-000000000003',
} as const;
