import { ago, mockDelay, newId } from './delay.js';
import type {
  AccommodationPool,
  AccommodationRequestDraft,
  AccommodationRoomDraft,
  RoomAllotmentDraft,
  SelfAccommodationStatus,
} from './types.js';
import { ACCOMMODATION_MOCK_IDS } from './types.js';

export class AccommodationServiceError extends Error {
  constructor(
    public readonly code:
      | 'notFound'
      | 'duplicateRoom'
      | 'roomFull'
      | 'duplicateGuest'
      | 'invalidDates',
  ) {
    super(code);
    this.name = 'AccommodationServiceError';
  }
}

function poolCapacity(pool: AccommodationPool): number {
  return pool.rooms.reduce((sum, room) => sum + room.capacity, 0);
}

function poolAllottedCount(pool: AccommodationPool): number {
  return pool.rooms.reduce((sum, room) => sum + room.allotments.length, 0);
}

function seedPools(): AccommodationPool[] {
  const guestOne = {
    id: 'AC300001-0000-4000-8000-000000000001',
    name: 'Ananya Rao',
    email: 'ananya@example.com',
    phone: '+91 98765 10001',
  };
  const guestTwo = {
    id: 'AC300002-0000-4000-8000-000000000002',
    name: 'David Kim',
    email: 'david@example.com',
  };

  return [
    {
      id: ACCOMMODATION_MOCK_IDS.northPool,
      name: 'North Residency',
      location: 'North campus · Gate 2',
      status: 'Filling fast',
      latestStatus: 'Two twin beds remain available',
      updatedAt: ago(2400),
      rooms: [
        {
          id: ACCOMMODATION_MOCK_IDS.room101,
          number: 'N-101',
          floor: 'Ground floor',
          type: 'Twin',
          capacity: 2,
          notes: 'Near the reception desk',
          allotments: [
            {
              id: 'AC400001-0000-4000-8000-000000000001',
              guest: guestOne,
              allottedAt: ago(86400),
              notes: 'Vegetarian meals',
            },
          ],
        },
        {
          id: ACCOMMODATION_MOCK_IDS.room102,
          number: 'N-102',
          floor: 'Ground floor',
          type: 'Twin',
          capacity: 2,
          notes: '',
          allotments: [
            {
              id: 'AC400002-0000-4000-8000-000000000002',
              guest: guestTwo,
              allottedAt: ago(43200),
            },
          ],
        },
      ],
    },
    {
      id: ACCOMMODATION_MOCK_IDS.gardenPool,
      name: 'Garden Guest House',
      location: 'East garden · Block C',
      status: 'Ready',
      latestStatus: 'All rooms inspected and ready',
      updatedAt: ago(7200),
      rooms: [
        {
          id: ACCOMMODATION_MOCK_IDS.room201,
          number: 'G-201',
          floor: 'First floor',
          type: 'Suite',
          capacity: 2,
          notes: 'Accessible by lift',
          allotments: [],
        },
        {
          id: 'AC200004-0000-4000-8000-000000000004',
          number: 'G-202',
          floor: 'First floor',
          type: 'Single',
          capacity: 1,
          notes: '',
          allotments: [],
        },
      ],
    },
  ];
}

class MockAccommodationServiceImpl {
  private pools: AccommodationPool[];
  private statuses: Map<string, SelfAccommodationStatus>;

  constructor() {
    this.pools = seedPools();
    const checkIn = new Date();
    checkIn.setDate(checkIn.getDate() + 1);
    const checkOut = new Date();
    checkOut.setDate(checkOut.getDate() + 4);

    this.statuses = new Map([
      [
        ACCOMMODATION_MOCK_IDS.currentUser,
        {
          state: 'Room allotted',
          poolName: 'North Residency',
          roomNumber: 'N-101',
          checkIn,
          checkOut,
          updatedAt: ago(2400),
        },
      ],
    ]);
  }

  private poolIndex(id: string): number {
    const index = this.pools.findIndex((pool) => pool.id === id);
    if (index < 0) {
      throw new AccommodationServiceError('notFound');
    }
    return index;
  }

  private roomIndex(poolIndex: number, roomId: string): number {
    const index = this.pools[poolIndex]!.rooms.findIndex((room) => room.id === roomId);
    if (index < 0) {
      throw new AccommodationServiceError('notFound');
    }
    return index;
  }

  private touchPool(poolIndex: number, message: string): void {
    const pool = this.pools[poolIndex]!;
    pool.latestStatus = message;
    pool.updatedAt = new Date();
    const available = poolCapacity(pool) - poolAllottedCount(pool);
    pool.status = available === 0 ? 'Full' : available <= 2 ? 'Filling fast' : 'Ready';
  }

  async fetchPools(): Promise<AccommodationPool[]> {
    await mockDelay(180);
    return [...this.pools].sort((a, b) => a.name.localeCompare(b.name));
  }

  async fetchPool(id: string): Promise<AccommodationPool> {
    await mockDelay(180);
    const pool = this.pools.find((item) => item.id === id);
    if (!pool) {
      throw new AccommodationServiceError('notFound');
    }
    return pool;
  }

  async createRoom(poolID: string, draft: AccommodationRoomDraft): Promise<void> {
    await mockDelay(180);
    const poolIndex = this.poolIndex(poolID);
    const number = draft.number.trim();
    const duplicate = this.pools[poolIndex]!.rooms.some(
      (room) => room.number.localeCompare(number, undefined, { sensitivity: 'accent' }) === 0,
    );
    if (duplicate) {
      throw new AccommodationServiceError('duplicateRoom');
    }

    this.pools[poolIndex]!.rooms.push({
      id: newId(),
      number,
      floor: draft.floor.trim(),
      type: draft.type,
      capacity: draft.capacity,
      notes: draft.notes.trim(),
      allotments: [],
    });
    this.touchPool(poolIndex, `Room ${number} added`);
  }

  async updateRoom(roomID: string, poolID: string, draft: AccommodationRoomDraft): Promise<void> {
    await mockDelay(180);
    const poolIndex = this.poolIndex(poolID);
    const roomIndex = this.roomIndex(poolIndex, roomID);
    const number = draft.number.trim();
    const duplicate = this.pools[poolIndex]!.rooms.some(
      (room, index) =>
        index !== roomIndex &&
        room.number.localeCompare(number, undefined, { sensitivity: 'accent' }) === 0,
    );
    if (duplicate) {
      throw new AccommodationServiceError('duplicateRoom');
    }

    const existing = this.pools[poolIndex]!.rooms[roomIndex]!;
    this.pools[poolIndex]!.rooms[roomIndex] = {
      id: existing.id,
      number,
      floor: draft.floor.trim(),
      type: draft.type,
      capacity: Math.max(draft.capacity, existing.allotments.length),
      notes: draft.notes.trim(),
      allotments: existing.allotments,
    };
    this.touchPool(poolIndex, `Room ${number} updated`);
  }

  async deleteRoom(roomID: string, poolID: string): Promise<void> {
    await mockDelay(180);
    const poolIndex = this.poolIndex(poolID);
    const roomIndex = this.roomIndex(poolIndex, roomID);
    const number = this.pools[poolIndex]!.rooms[roomIndex]!.number;
    this.pools[poolIndex]!.rooms.splice(roomIndex, 1);
    this.touchPool(poolIndex, `Room ${number} removed`);
  }

  async assignRoom(roomID: string, poolID: string, draft: RoomAllotmentDraft): Promise<void> {
    await mockDelay(180);
    const poolIndex = this.poolIndex(poolID);
    const roomIndex = this.roomIndex(poolIndex, roomID);
    const room = this.pools[poolIndex]!.rooms[roomIndex]!;
    const availableBeds = Math.max(0, room.capacity - room.allotments.length);

    if (availableBeds <= 0) {
      throw new AccommodationServiceError('roomFull');
    }

    const email = draft.email.trim();
    const duplicateGuest = room.allotments.some(
      (allotment) =>
        allotment.guest.email.localeCompare(email, undefined, { sensitivity: 'accent' }) === 0,
    );
    if (duplicateGuest) {
      throw new AccommodationServiceError('duplicateGuest');
    }

    const guest = {
      id: newId(),
      name: draft.guestName.trim(),
      email,
      phone: draft.phone.trim() || undefined,
    };

    room.allotments.push({
      id: newId(),
      guest,
      allottedAt: new Date(),
      notes: draft.notes.trim() || undefined,
    });

    this.touchPool(poolIndex, `${guest.name} allotted to room ${room.number}`);
  }

  async unassign(allotmentID: string, roomID: string, poolID: string): Promise<void> {
    await mockDelay(180);
    const poolIndex = this.poolIndex(poolID);
    const roomIndex = this.roomIndex(poolIndex, roomID);
    const room = this.pools[poolIndex]!.rooms[roomIndex]!;
    const allotmentIndex = room.allotments.findIndex((item) => item.id === allotmentID);
    if (allotmentIndex < 0) {
      throw new AccommodationServiceError('notFound');
    }

    const guestName = room.allotments[allotmentIndex]!.guest.name;
    room.allotments.splice(allotmentIndex, 1);
    this.touchPool(poolIndex, `${guestName} unassigned`);
  }

  async fetchMyStatus(userID: string): Promise<SelfAccommodationStatus> {
    await mockDelay(180);
    return (
      this.statuses.get(userID) ?? {
        state: 'Not requested',
        updatedAt: new Date(),
      }
    );
  }

  async submitRequest(draft: AccommodationRequestDraft, requesterID: string): Promise<void> {
    await mockDelay(180);
    if (draft.checkOut.getTime() <= draft.checkIn.getTime()) {
      throw new AccommodationServiceError('invalidDates');
    }

    this.statuses.set(requesterID, {
      state: 'Request pending',
      checkIn: draft.checkIn,
      checkOut: draft.checkOut,
      updatedAt: new Date(),
    });
  }
}

export const mockAccommodationService = new MockAccommodationServiceImpl();

export const fetchPools = mockAccommodationService.fetchPools.bind(mockAccommodationService);
export const fetchPool = mockAccommodationService.fetchPool.bind(mockAccommodationService);
export const createRoom = mockAccommodationService.createRoom.bind(mockAccommodationService);
export const updateRoom = mockAccommodationService.updateRoom.bind(mockAccommodationService);
export const deleteRoom = mockAccommodationService.deleteRoom.bind(mockAccommodationService);
export const assignRoom = mockAccommodationService.assignRoom.bind(mockAccommodationService);
export const unassign = mockAccommodationService.unassign.bind(mockAccommodationService);
export const fetchMyStatus = mockAccommodationService.fetchMyStatus.bind(mockAccommodationService);
export const submitRequest = mockAccommodationService.submitRequest.bind(mockAccommodationService);
