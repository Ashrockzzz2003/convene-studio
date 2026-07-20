import { mockDelay } from './delay.js';
import { MOCK_VENUE_IDS } from './mockVenueCatalog.js';
import type { StaffAssignment, StaffAssignmentTarget, StaffCategory, StaffMember } from './types.js';
import { staffAssignmentTargetEquals } from './types.js';

export class StaffServiceError extends Error {
  constructor(public readonly code: 'notFound' | 'duplicateEmail') {
    super(code);
    this.name = 'StaffServiceError';
  }
}

const seedMembers: StaffMember[] = [
  {
    id: '51100001-0000-4000-8000-000000000001',
    name: 'Meera S.',
    email: 'meera@amrita.edu',
    phone: '+91 90000 00001',
    category: 'COLLEGE_STAFF',
    verticals: ['HALL', 'PR'],
    isAvailable: true,
  },
  {
    id: '51100002-0000-4000-8000-000000000002',
    name: 'Ravi K.',
    email: 'ravi@student.amrita.edu',
    phone: '+91 90000 00002',
    category: 'STUDENT',
    verticals: ['HALL', 'TRANSPORT'],
    isAvailable: true,
  },
  {
    id: '51100003-0000-4000-8000-000000000003',
    name: 'Anita Joseph',
    email: 'anita@vendor.example',
    phone: '',
    category: 'OTHER',
    verticals: ['FOOD'],
    isAvailable: true,
  },
];

const seedAssignments: StaffAssignment[] = [
  {
    id: '51200001-0000-4000-8000-000000000001',
    staffID: '51100001-0000-4000-8000-000000000001',
    target: { kind: 'venue', id: MOCK_VENUE_IDS.hallId },
    role: 'Venue lead',
    status: 'ONGOING',
  },
  {
    id: '51200002-0000-4000-8000-000000000002',
    staffID: '51100002-0000-4000-8000-000000000002',
    target: { kind: 'venue', id: MOCK_VENUE_IDS.hallId },
    role: 'Stage crew',
    status: 'UPCOMING',
  },
];

class MockStaffServiceImpl {
  private members: StaffMember[];
  private storedAssignments: StaffAssignment[];

  constructor() {
    this.members = structuredClone(seedMembers);
    this.storedAssignments = structuredClone(seedAssignments);
  }

  async listMembers(query?: string, category?: StaffCategory): Promise<StaffMember[]> {
    await mockDelay(180);
    const normalized = (query ?? '').trim().toLowerCase();
    return this.members
      .filter((member) => category == null || member.category === category)
      .filter(
        (member) =>
          normalized.length === 0 ||
          member.name.toLowerCase().includes(normalized) ||
          member.email.toLowerCase().includes(normalized),
      )
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  async member(id: string): Promise<StaffMember> {
    await mockDelay(180);
    const found = this.members.find((item) => item.id === id);
    if (!found) {
      throw new StaffServiceError('notFound');
    }
    return found;
  }

  async saveMember(member: StaffMember): Promise<void> {
    await mockDelay(180);
    const duplicate = this.members.some(
      (item) =>
        item.id !== member.id &&
        item.email.localeCompare(member.email, undefined, { sensitivity: 'accent' }) === 0,
    );
    if (duplicate) {
      throw new StaffServiceError('duplicateEmail');
    }

    const index = this.members.findIndex((item) => item.id === member.id);
    if (index >= 0) {
      this.members[index] = member;
    } else {
      this.members.push(member);
    }
  }

  async deleteMember(id: string): Promise<void> {
    await mockDelay(180);
    if (!this.members.some((item) => item.id === id)) {
      throw new StaffServiceError('notFound');
    }
    this.members = this.members.filter((item) => item.id !== id);
    this.storedAssignments = this.storedAssignments.filter((item) => item.staffID !== id);
  }

  async assignments(target: StaffAssignmentTarget): Promise<StaffAssignment[]> {
    await mockDelay(180);
    return this.storedAssignments.filter((item) => staffAssignmentTargetEquals(item.target, target));
  }

  async saveAssignment(assignment: StaffAssignment): Promise<void> {
    await mockDelay(180);
    if (!this.members.some((item) => item.id === assignment.staffID)) {
      throw new StaffServiceError('notFound');
    }

    const index = this.storedAssignments.findIndex((item) => item.id === assignment.id);
    if (index >= 0) {
      this.storedAssignments[index] = assignment;
    } else {
      this.storedAssignments.push(assignment);
    }
  }

  async deleteAssignment(id: string): Promise<void> {
    await mockDelay(180);
    if (!this.storedAssignments.some((item) => item.id === id)) {
      throw new StaffServiceError('notFound');
    }
    this.storedAssignments = this.storedAssignments.filter((item) => item.id !== id);
  }
}

export const mockStaffService = new MockStaffServiceImpl();

export const listMembers = mockStaffService.listMembers.bind(mockStaffService);
export const member = mockStaffService.member.bind(mockStaffService);
export const saveMember = mockStaffService.saveMember.bind(mockStaffService);
export const deleteMember = mockStaffService.deleteMember.bind(mockStaffService);
export const assignments = mockStaffService.assignments.bind(mockStaffService);
export const saveAssignment = mockStaffService.saveAssignment.bind(mockStaffService);
export const deleteAssignment = mockStaffService.deleteAssignment.bind(mockStaffService);
