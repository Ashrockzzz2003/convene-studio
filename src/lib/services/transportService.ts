import { ago, fromNow, mockDelay, newId, toISO, fromISO } from './delay.js';
import type {
  CabUserRequest,
  CreateAndAllotCabBody,
  RequestCabBody,
  SendTransportNotificationBody,
  StaffAllotmentTask,
  TransportFleetAssignment,
  TransportNotification,
} from './types.js';
import {
  fleetMetaFromAssignment,
  isFleetRecorded,
  isTransportStatusActive,
} from './types.js';

export class TransportServiceError extends Error {
  constructor(
    public readonly code: 'duplicateRequest' | 'notFound' | 'invalidTransition',
    public readonly fromStatus?: string,
  ) {
    super(code);
    this.name = 'TransportServiceError';
  }
}

function cabUserRequest(task: StaffAllotmentTask): CabUserRequest {
  const expectedIso =
    task.selfServeMeta?.expectedTimeOfArrival ??
    task.fleetMeta?.expectedTimeOfArrival ??
    (task.startTime ? toISO(task.startTime) : undefined);
  const expectedAt = expectedIso ? fromISO(expectedIso) : undefined;
  const isPast = expectedAt ? expectedAt.getTime() < Date.now() : false;
  const fleetAssigned = isFleetRecorded(task.fleetMeta);

  return {
    task,
    pickupAssigned: task.assigneeUserId != null || fleetAssigned,
    assigneeUserId: task.assigneeUserId,
    expectedPickupAt: expectedAt,
    isExpectedPickupTimePast: isPast,
  };
}

function seedTasks(): StaffAllotmentTask[] {
  const requesterA = 'B1000001-0000-4000-8000-000000000001';
  const requesterB = 'B1000002-0000-4000-8000-000000000002';
  const requesterC = 'B1000003-0000-4000-8000-000000000003';

  return [
    {
      id: 'C1000001-0000-4000-8000-000000000001',
      title: 'Cab request — Meera S.',
      desc: 'VIP guest — placard at arrivals',
      statusUpdatesSummary: 'No status update yet',
      vertical: 'TRANSPORT',
      isOffline: true,
      startTime: fromNow(3600),
      selfServeMeta: {
        kind: 'self_serve_cab_request',
        requesterUserId: requesterA,
        pickupLocation: 'AIRPORT',
        expectedTimeOfArrival: toISO(fromNow(3600)),
        notes: 'VIP guest — placard at arrivals',
      },
      status: 'UPCOMING',
      createdAt: ago(3600),
      updatedAt: ago(3600),
      transportStatus: 'NEW',
    },
    {
      id: 'C1000002-0000-4000-8000-000000000002',
      title: 'Cab request — Ravi K.',
      statusUpdatesSummary: 'Driver en route',
      vertical: 'TRANSPORT',
      isOffline: true,
      startTime: fromNow(7200),
      fleetMeta: {
        requestedBy: 'Transport desk',
        regNo: 'TN 09 AB 1234',
        driverName: 'Kumar',
        driverContact: '+91 98765 43210',
        carModel: 'Innova',
        carType: 'AMRITA',
        expectedTimeOfArrival: toISO(fromNow(7200)),
        pickupLocation: 'RAILWAY_STATION',
      },
      status: 'ONGOING',
      createdAt: ago(7200),
      updatedAt: ago(1800),
      transportStatus: 'ALLOTTED',
    },
    {
      id: 'C1000003-0000-4000-8000-000000000003',
      title: 'Cab request — Comms Team',
      desc: 'Press kit in boot',
      statusUpdatesSummary: 'No status update yet',
      vertical: 'TRANSPORT',
      isOffline: true,
      startTime: ago(1800),
      selfServeMeta: {
        kind: 'self_serve_cab_request',
        requesterUserId: requesterB,
        pickupLocation: 'GOOGLE_MAPS_URL',
        expectedTimeOfArrival: toISO(ago(1800)),
        mapsUrl: 'https://maps.google.com/?q=Media+Center',
        notes: 'Press kit in boot',
      },
      status: 'UPCOMING',
      createdAt: ago(8600),
      updatedAt: ago(8600),
      transportStatus: 'NEW',
    },
    {
      id: 'C1000004-0000-4000-8000-000000000004',
      title: 'Cab request — Prof. Iyer',
      desc: 'Keynote speaker drop-off',
      statusUpdatesSummary: 'Trip completed',
      vertical: 'TRANSPORT',
      isOffline: true,
      startTime: ago(14400),
      endTime: ago(10800),
      fleetMeta: {
        requestedBy: 'Speaker liaison',
        regNo: 'TN 37 CD 5678',
        driverName: 'Selvam',
        driverContact: '+91 90876 54321',
        carModel: 'Etios',
        carType: 'RED_TAXI',
        expectedTimeOfArrival: toISO(ago(14400)),
        pickupLocation: 'AIRPORT',
      },
      status: 'COMPLETED',
      createdAt: ago(86400),
      updatedAt: ago(10800),
      transportStatus: 'DONE',
    },
    {
      id: 'C1000005-0000-4000-8000-000000000005',
      title: 'Cab request — Anita D.',
      statusUpdatesSummary: 'Request cancelled',
      vertical: 'TRANSPORT',
      isOffline: true,
      startTime: fromNow(10800),
      selfServeMeta: {
        kind: 'self_serve_cab_request',
        requesterUserId: requesterC,
        pickupLocation: 'RAILWAY_STATION',
        expectedTimeOfArrival: toISO(fromNow(10800)),
        notes: 'Arriving on the Kovai Express',
      },
      status: 'COMPLETED',
      createdAt: ago(21600),
      updatedAt: ago(4200),
      transportStatus: 'CANCELLED',
      cancellationReason: 'Guest rescheduled travel to next week',
    },
  ];
}

function seedNotifications(): TransportNotification[] {
  return [
    {
      id: 'TN100001-0000-4000-8000-000000000001',
      taskId: 'C1000002-0000-4000-8000-000000000002',
      audience: 'END_USER',
      message: 'Your cab TN 09 AB 1234 (Kumar) is on the way to the railway station.',
      sentBy: 'Transport desk',
      sentAt: ago(1800),
    },
    {
      id: 'TN100002-0000-4000-8000-000000000002',
      taskId: 'C1000004-0000-4000-8000-000000000004',
      audience: 'INVOLVED',
      message: 'Prof. Iyer dropped at the venue. Trip closed.',
      sentBy: 'Transport desk',
      sentAt: ago(10800),
    },
  ];
}

class MockTransportServiceImpl {
  private tasks: StaffAllotmentTask[];
  private notifications: TransportNotification[];

  constructor() {
    this.tasks = seedTasks();
    this.notifications = seedNotifications();
  }

  private indexOf(taskId: string): number {
    const index = this.tasks.findIndex((task) => task.id === taskId);
    if (index < 0) {
      throw new TransportServiceError('notFound');
    }
    return index;
  }

  async fetchMyCabRequests(requesterUserId: string): Promise<CabUserRequest[]> {
    await mockDelay(400);
    return this.tasks
      .filter((task) => task.selfServeMeta?.requesterUserId === requesterUserId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(cabUserRequest);
  }

  async submitCabRequest(body: RequestCabBody, requesterUserId: string): Promise<void> {
    await mockDelay(500);
    const hasActive = this.tasks.some(
      (task) =>
        task.selfServeMeta?.requesterUserId === requesterUserId &&
        isTransportStatusActive(task.transportStatus),
    );
    if (hasActive) {
      throw new TransportServiceError('duplicateRequest');
    }

    const eta = fromISO(body.expectedTimeOfArrival);
    const now = new Date();
    this.tasks.push({
      id: newId(),
      title: 'Cab request — Guest',
      desc: body.notes,
      statusUpdatesSummary: 'No status update yet',
      vertical: 'TRANSPORT',
      isOffline: true,
      startTime: eta,
      selfServeMeta: {
        kind: 'self_serve_cab_request',
        requesterUserId,
        pickupLocation: body.pickupLocation,
        expectedTimeOfArrival: body.expectedTimeOfArrival,
        mapsUrl: body.mapsUrl,
        notes: body.notes,
      },
      status: 'UPCOMING',
      createdAt: now,
      updatedAt: now,
      transportStatus: 'NEW',
    });
  }

  async fetchTransportTasks(): Promise<StaffAllotmentTask[]> {
    await mockDelay(400);
    return this.tasks
      .filter((task) => task.vertical === 'TRANSPORT')
      .sort((a, b) => {
        const left = a.startTime?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const right = b.startTime?.getTime() ?? Number.MAX_SAFE_INTEGER;
        return left - right;
      });
  }

  async fetchTransportTask(id: string): Promise<StaffAllotmentTask> {
    await mockDelay(180);
    const task = this.tasks.find((item) => item.id === id);
    if (!task) {
      throw new TransportServiceError('notFound');
    }
    return task;
  }

  async assignFleet(taskId: string, assignment: TransportFleetAssignment): Promise<void> {
    await mockDelay(400);
    const index = this.indexOf(taskId);
    const task = this.tasks[index]!;
    if (!isTransportStatusActive(task.transportStatus)) {
      throw new TransportServiceError('invalidTransition', task.transportStatus);
    }

    task.fleetMeta = fleetMetaFromAssignment(assignment);
    task.status = 'ONGOING';
    task.transportStatus = 'ALLOTTED';
    task.statusUpdatesSummary = `Cab ${assignment.regNo} allotted`;
    task.updatedAt = new Date();
  }

  async createAndAllotCab(body: CreateAndAllotCabBody): Promise<void> {
    await mockDelay(500);
    const eta = fromISO(body.assignment.expectedTimeOfArrival);
    const now = new Date();
    this.tasks.push({
      id: newId(),
      title: `Cab request — ${body.guestName}`,
      desc: body.notes,
      statusUpdatesSummary: `Cab ${body.assignment.regNo} allotted`,
      vertical: 'TRANSPORT',
      isOffline: true,
      startTime: eta,
      fleetMeta: fleetMetaFromAssignment(body.assignment),
      status: 'ONGOING',
      createdAt: now,
      updatedAt: now,
      transportStatus: 'ALLOTTED',
    });
  }

  async cancelRequest(taskId: string, reason?: string): Promise<void> {
    await mockDelay(400);
    const index = this.indexOf(taskId);
    const task = this.tasks[index]!;
    if (!isTransportStatusActive(task.transportStatus)) {
      throw new TransportServiceError('invalidTransition', task.transportStatus);
    }

    task.transportStatus = 'CANCELLED';
    task.cancellationReason = reason?.trim() || undefined;
    task.status = 'COMPLETED';
    task.statusUpdatesSummary = 'Request cancelled';
    task.updatedAt = new Date();
  }

  async completeRequest(taskId: string): Promise<void> {
    await mockDelay(400);
    const index = this.indexOf(taskId);
    const task = this.tasks[index]!;
    if (task.transportStatus !== 'ALLOTTED') {
      throw new TransportServiceError('invalidTransition', task.transportStatus);
    }

    task.transportStatus = 'DONE';
    task.status = 'COMPLETED';
    task.statusUpdatesSummary = 'Trip completed';
    task.updatedAt = new Date();
  }

  async fetchNotifications(taskId: string): Promise<TransportNotification[]> {
    await mockDelay(180);
    return this.notifications
      .filter((item) => item.taskId === taskId)
      .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime());
  }

  async sendNotification(body: SendTransportNotificationBody): Promise<void> {
    await mockDelay(400);
    if (!this.tasks.some((task) => task.id === body.taskId)) {
      throw new TransportServiceError('notFound');
    }

    this.notifications.push({
      id: newId(),
      taskId: body.taskId,
      audience: body.audience,
      message: body.message.trim(),
      sentBy: 'Transport desk',
      sentAt: new Date(),
    });
  }
}

export const mockTransportService = new MockTransportServiceImpl();

export const fetchMyCabRequests = mockTransportService.fetchMyCabRequests.bind(mockTransportService);
export const submitCabRequest = mockTransportService.submitCabRequest.bind(mockTransportService);
export const fetchTransportTasks = mockTransportService.fetchTransportTasks.bind(mockTransportService);
export const fetchTransportTask = mockTransportService.fetchTransportTask.bind(mockTransportService);
export const assignFleet = mockTransportService.assignFleet.bind(mockTransportService);
export const createAndAllotCab = mockTransportService.createAndAllotCab.bind(mockTransportService);
export const cancelRequest = mockTransportService.cancelRequest.bind(mockTransportService);
export const completeRequest = mockTransportService.completeRequest.bind(mockTransportService);
export const fetchTransportNotifications =
  mockTransportService.fetchNotifications.bind(mockTransportService);
export const sendTransportNotification =
  mockTransportService.sendNotification.bind(mockTransportService);
