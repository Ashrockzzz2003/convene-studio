import { mockDelay, newId } from './delay.js';
import type {
  BillDraft,
  FinanceBill,
  FinanceProcurement,
  FinanceTimelineEvent,
  FinanceWorkflowStatus,
} from './types.js';

export class FinanceServiceError extends Error {
  constructor(
    public readonly code: 'procurementNotFound' | 'billNotFound' | 'commentNotFound' | 'invalidTransition',
  ) {
    super(code);
    this.name = 'FinanceServiceError';
  }
}

function seed(): { procurements: FinanceProcurement[]; bills: FinanceBill[] } {
  const procurementA = 'FA000001-0000-4000-8000-000000000001';
  const procurementB = 'FA000002-0000-4000-8000-000000000002';
  const procurementC = 'FA000003-0000-4000-8000-000000000003';
  const billA = 'FB000001-0000-4000-8000-000000000001';
  const billB = 'FB000002-0000-4000-8000-000000000002';
  const now = Date.now();

  const bills: FinanceBill[] = [
    {
      id: billA,
      procurementID: procurementA,
      billNumber: 'INV-2026-041',
      vendorName: 'Lotus Event Rentals',
      amount: { paise: 18_750_000 },
      issuedOn: new Date(now - 864_000_000),
      dueOn: new Date(now + 1_728_000_000),
      status: 'submitted',
      notes: 'Stage and lighting advance.',
      createdAt: new Date(now - 864_000_000),
      updatedAt: new Date(now - 172_800_000),
    },
    {
      id: billB,
      procurementID: procurementB,
      billNumber: 'CAT-7782',
      vendorName: 'Saffron Kitchens',
      amount: { paise: 8_420_000 },
      issuedOn: new Date(now - 1_296_000_000),
      dueOn: new Date(now - 86_400_000),
      status: 'paid',
      notes: 'Final catering settlement.',
      createdAt: new Date(now - 1_296_000_000),
      updatedAt: new Date(now - 259_200_000),
    },
  ];

  const procurements: FinanceProcurement[] = [
    {
      id: procurementA,
      title: 'Main stage lighting',
      purpose: 'Lighting rig and control desk for the closing ceremony.',
      category: 'Production',
      venueName: 'Grand Auditorium',
      requestedBy: 'Ananya Rao',
      vendorName: 'Lotus Event Rentals',
      amount: { paise: 18_750_000 },
      neededBy: new Date(now + 604_800_000),
      status: 'pendingApproval',
      comments: [
        {
          id: 'FC000001-0000-4000-8000-000000000001',
          authorName: 'Finance Desk',
          body: 'Please confirm that transport is included in the quote.',
          version: 2,
          createdAt: new Date(now - 259_200_000),
          updatedAt: new Date(now - 172_800_000),
        },
      ],
      timeline: [
        {
          id: 'FD000001-0000-4000-8000-000000000001',
          title: 'Sent for approval',
          detail: 'Submitted by Ananya Rao',
          occurredAt: new Date(now - 345_600_000),
        },
        {
          id: 'FD000002-0000-4000-8000-000000000002',
          title: 'Procurement created',
          occurredAt: new Date(now - 432_000_000),
        },
      ],
      linkedBillIDs: [billA],
      createdAt: new Date(now - 432_000_000),
      updatedAt: new Date(now - 172_800_000),
    },
    {
      id: procurementB,
      title: 'Volunteer catering',
      purpose: 'Lunch and refreshments for 240 volunteers.',
      category: 'Food',
      venueName: 'Convention Centre',
      requestedBy: 'Rahul Menon',
      vendorName: 'Saffron Kitchens',
      amount: { paise: 8_420_000 },
      neededBy: new Date(now + 259_200_000),
      status: 'approved',
      comments: [],
      timeline: [
        {
          id: 'FD000003-0000-4000-8000-000000000003',
          title: 'Procurement approved',
          detail: 'Approved by Finance Desk',
          occurredAt: new Date(now - 604_800_000),
        },
      ],
      linkedBillIDs: [billB],
      createdAt: new Date(now - 1_209_600_000),
      updatedAt: new Date(now - 259_200_000),
    },
    {
      id: procurementC,
      title: 'Directional signage',
      purpose: 'Weatherproof wayfinding signs across the campus.',
      category: 'Design',
      venueName: 'All venues',
      requestedBy: 'Meera Shah',
      vendorName: 'Northstar Prints',
      amount: { paise: 3_680_000 },
      neededBy: new Date(now + 864_000_000),
      status: 'rejected',
      comments: [],
      timeline: [
        {
          id: 'FD000004-0000-4000-8000-000000000004',
          title: 'Procurement rejected',
          detail: 'Revised vendor quotes requested',
          occurredAt: new Date(now - 86_400_000),
        },
      ],
      linkedBillIDs: [],
      createdAt: new Date(now - 691_200_000),
      updatedAt: new Date(now - 86_400_000),
    },
  ];

  return { procurements, bills };
}

class MockFinanceServiceImpl {
  private procurements: FinanceProcurement[];
  private bills: FinanceBill[];

  constructor() {
    const seedData = seed();
    this.procurements = seedData.procurements;
    this.bills = seedData.bills;
  }

  private link(bill: FinanceBill, procurementID: string | undefined, at: Date): void {
    if (!procurementID) return;
    const index = this.procurements.findIndex((item) => item.id === procurementID);
    if (index < 0) return;

    const procurement = this.procurements[index]!;
    if (!procurement.linkedBillIDs.includes(bill.id)) {
      procurement.linkedBillIDs.push(bill.id);
    }

    const event: FinanceTimelineEvent = {
      id: newId(),
      title: 'Bill linked',
      detail: bill.billNumber,
      occurredAt: at,
    };
    procurement.timeline.unshift(event);
    procurement.updatedAt = at;
  }

  private unlink(billID: string, procurementID: string | undefined): void {
    if (!procurementID) return;
    const index = this.procurements.findIndex((item) => item.id === procurementID);
    if (index < 0) return;

    const procurement = this.procurements[index]!;
    procurement.linkedBillIDs = procurement.linkedBillIDs.filter((id) => id !== billID);
    procurement.updatedAt = new Date();
  }

  async fetchProcurements(): Promise<FinanceProcurement[]> {
    await mockDelay(180);
    return [...this.procurements].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  async fetchBills(): Promise<FinanceBill[]> {
    await mockDelay(180);
    return [...this.bills].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  async setProcurementStatus(id: string, status: FinanceWorkflowStatus): Promise<void> {
    const index = this.procurements.findIndex((item) => item.id === id);
    if (index < 0) {
      throw new FinanceServiceError('procurementNotFound');
    }

    const procurement = this.procurements[index]!;
    if (
      procurement.status !== 'pendingApproval' ||
      (status !== 'approved' && status !== 'rejected')
    ) {
      throw new FinanceServiceError('invalidTransition');
    }

    const now = new Date();
    procurement.status = status;
    procurement.updatedAt = now;
    procurement.timeline.unshift({
      id: newId(),
      title: status === 'approved' ? 'Procurement approved' : 'Procurement rejected',
      detail: 'Finance workflow updated',
      occurredAt: now,
    });
  }

  async addComment(procurementID: string, body: string, authorName: string): Promise<void> {
    const index = this.procurements.findIndex((item) => item.id === procurementID);
    if (index < 0) {
      throw new FinanceServiceError('procurementNotFound');
    }

    const now = new Date();
    this.procurements[index]!.comments.unshift({
      id: newId(),
      authorName,
      body,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
    this.procurements[index]!.updatedAt = now;
  }

  async editComment(procurementID: string, commentID: string, body: string): Promise<void> {
    const procurementIndex = this.procurements.findIndex((item) => item.id === procurementID);
    if (procurementIndex < 0) {
      throw new FinanceServiceError('procurementNotFound');
    }

    const commentIndex = this.procurements[procurementIndex]!.comments.findIndex(
      (item) => item.id === commentID,
    );
    if (commentIndex < 0) {
      throw new FinanceServiceError('commentNotFound');
    }

    const now = new Date();
    const comment = this.procurements[procurementIndex]!.comments[commentIndex]!;
    comment.body = body;
    comment.version += 1;
    comment.updatedAt = now;
    this.procurements[procurementIndex]!.updatedAt = now;
  }

  async removeComment(procurementID: string, commentID: string): Promise<void> {
    const procurementIndex = this.procurements.findIndex((item) => item.id === procurementID);
    if (procurementIndex < 0) {
      throw new FinanceServiceError('procurementNotFound');
    }

    const procurement = this.procurements[procurementIndex]!;
    if (!procurement.comments.some((item) => item.id === commentID)) {
      throw new FinanceServiceError('commentNotFound');
    }

    procurement.comments = procurement.comments.filter((item) => item.id !== commentID);
    procurement.updatedAt = new Date();
  }

  async createBill(draft: BillDraft): Promise<void> {
    const now = new Date();
    const bill: FinanceBill = {
      id: newId(),
      procurementID: draft.procurementID,
      billNumber: draft.billNumber,
      vendorName: draft.vendorName,
      amount: draft.amount,
      issuedOn: draft.issuedOn,
      dueOn: draft.dueOn,
      status: draft.status,
      notes: draft.notes,
      createdAt: now,
      updatedAt: now,
    };
    this.bills.push(bill);
    this.link(bill, draft.procurementID, now);
  }

  async updateBill(id: string, draft: BillDraft): Promise<void> {
    const index = this.bills.findIndex((item) => item.id === id);
    if (index < 0) {
      throw new FinanceServiceError('billNotFound');
    }

    const previousProcurementID = this.bills[index]!.procurementID;
    const now = new Date();
    const bill = this.bills[index]!;
    bill.procurementID = draft.procurementID;
    bill.billNumber = draft.billNumber;
    bill.vendorName = draft.vendorName;
    bill.amount = draft.amount;
    bill.issuedOn = draft.issuedOn;
    bill.dueOn = draft.dueOn;
    bill.status = draft.status;
    bill.notes = draft.notes;
    bill.updatedAt = now;

    if (previousProcurementID !== draft.procurementID) {
      this.unlink(id, previousProcurementID);
      this.link(bill, draft.procurementID, now);
    }
  }

  async cancelBill(id: string): Promise<void> {
    const index = this.bills.findIndex((item) => item.id === id);
    if (index < 0) {
      throw new FinanceServiceError('billNotFound');
    }
    this.bills[index]!.status = 'cancelled';
    this.bills[index]!.updatedAt = new Date();
  }
}

export const mockFinanceService = new MockFinanceServiceImpl();

export const fetchProcurements = mockFinanceService.fetchProcurements.bind(mockFinanceService);
export const fetchBills = mockFinanceService.fetchBills.bind(mockFinanceService);
export const setProcurementStatus = mockFinanceService.setProcurementStatus.bind(mockFinanceService);
export const addComment = mockFinanceService.addComment.bind(mockFinanceService);
export const editComment = mockFinanceService.editComment.bind(mockFinanceService);
export const removeComment = mockFinanceService.removeComment.bind(mockFinanceService);
export const createBill = mockFinanceService.createBill.bind(mockFinanceService);
export const updateBill = mockFinanceService.updateBill.bind(mockFinanceService);
export const cancelBill = mockFinanceService.cancelBill.bind(mockFinanceService);
