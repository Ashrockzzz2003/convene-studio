import { z } from "zod";
import { ApiError, apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  activeAllotments,
  availableBeds,
  assignCandidatesSchema,
  type BedAllotDraft,
  type BedAllotment,
  type BedAllotUpdate,
  bedAllotmentSchema,
  defaultStayWindow,
  derivePoolStatus,
  type Pool,
  type PoolDraft,
  poolListSchema,
  poolSchema,
  type Room,
  type RoomDraft,
  roomListSchema,
  roomSchema,
  type SelfStatus,
  selfStatusSchema,
  type StayRequestDraft,
} from "@/lib/stay/types";

const poolPath = (id?: string, rest = "") =>
  id ? `/accommodation/pool/${encodeURIComponent(id)}${rest}` : "/accommodation/pool";

const roomPath = (poolId: string, roomId?: string, rest = "") =>
  roomId
    ? `/accommodation/pool/${encodeURIComponent(poolId)}/rooms/${encodeURIComponent(roomId)}${rest}`
    : `/accommodation/pool/${encodeURIComponent(poolId)}/rooms`;

export async function listAssignCandidates(signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listAssignCandidates();
  return apiRequest("/accommodation/assign-candidates", {
    schema: assignCandidatesSchema,
    signal,
  });
}

export async function listPools(signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listPools();
  return apiRequest("/accommodation/pool", { schema: poolListSchema, signal });
}

export async function getPool(id: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.getPool(id);
  return apiRequest(poolPath(id), { schema: poolSchema, signal });
}

export async function createPool(draft: PoolDraft) {
  const body = { name: draft.name.trim(), location: draft.location.trim() };
  if (USE_MOCK_API) return mock.createPool(body);
  return apiRequest("/accommodation/pool", { method: "POST", body, schema: poolSchema });
}

export async function updatePool(id: string, draft: Partial<PoolDraft>) {
  const body = {
    name: draft.name?.trim(),
    location: draft.location?.trim(),
  };
  if (USE_MOCK_API) return mock.updatePool(id, body);
  return apiRequest(poolPath(id), { method: "PATCH", body, schema: poolSchema });
}

export async function deletePool(id: string) {
  if (USE_MOCK_API) return mock.deletePool(id);
  await apiRequest(poolPath(id), { method: "DELETE", schema: z.unknown() });
}

export async function listRooms(poolId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listRooms(poolId);
  return apiRequest(roomPath(poolId), { schema: roomListSchema, signal });
}

export async function getRoom(poolId: string, roomId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.getRoom(poolId, roomId);
  return apiRequest(roomPath(poolId, roomId), { schema: roomSchema, signal });
}

export async function createRoom(poolId: string, draft: RoomDraft) {
  const body = {
    number: draft.number.trim(),
    floor: draft.floor.trim(),
    room_type: draft.roomType,
    capacity: draft.capacity,
    gender: draft.gender,
    ac: draft.ac,
    attached_bathroom: draft.attachedBathroom,
    notes: draft.notes?.trim() || null,
  };
  if (USE_MOCK_API) return mock.createRoom(poolId, body);
  return apiRequest(roomPath(poolId), { method: "POST", body, schema: roomSchema });
}

export async function updateRoom(poolId: string, roomId: string, draft: Partial<RoomDraft>) {
  const body = {
    number: draft.number?.trim(),
    floor: draft.floor?.trim(),
    room_type: draft.roomType,
    capacity: draft.capacity,
    gender: draft.gender,
    ac: draft.ac,
    attached_bathroom: draft.attachedBathroom,
    notes: draft.notes === undefined ? undefined : draft.notes?.trim() || null,
  };
  if (USE_MOCK_API) return mock.updateRoom(poolId, roomId, body);
  return apiRequest(roomPath(poolId, roomId), { method: "PATCH", body, schema: roomSchema });
}

export async function deleteRoom(poolId: string, roomId: string) {
  if (USE_MOCK_API) return mock.deleteRoom(poolId, roomId);
  await apiRequest(roomPath(poolId, roomId), { method: "DELETE", schema: z.unknown() });
}

/** Move a room to another pool; allotments stay on the room. */
export async function moveRoom(sourcePoolId: string, roomId: string, destPoolId: string) {
  if (USE_MOCK_API) return mock.moveRoom(sourcePoolId, roomId, destPoolId);
  return apiRequest(roomPath(sourcePoolId, roomId, "/move"), {
    method: "POST",
    body: { pool_id: destPoolId },
    schema: roomSchema,
  });
}

export async function allotGuest(poolId: string, roomId: string, draft: BedAllotDraft) {
  const body = {
    guest_name: draft.guestName.trim(),
    guest_email: draft.guestEmail.trim().toLowerCase(),
    notes: draft.notes?.trim() || null,
    check_in_at: draft.checkInAt,
    check_out_at: draft.checkOutAt,
  };
  if (USE_MOCK_API) return mock.allotGuest(poolId, roomId, body);
  return apiRequest(roomPath(poolId, roomId, "/allot"), {
    method: "POST",
    body,
    schema: bedAllotmentSchema,
  });
}

export async function updateAllotment(
  poolId: string,
  roomId: string,
  allotmentId: string,
  draft: BedAllotUpdate,
) {
  const body: Record<string, unknown> = {};
  if (draft.roomId) body.room_id = draft.roomId;
  if (draft.notes !== undefined) body.notes = draft.notes?.trim() || null;
  if (draft.checkInAt) body.check_in_at = draft.checkInAt;
  if (draft.checkOutAt) body.check_out_at = draft.checkOutAt;
  if (draft.amendmentType) body.amendment_type = draft.amendmentType;
  if (draft.amendmentReason?.trim()) body.amendment_reason = draft.amendmentReason.trim();
  if (USE_MOCK_API) return mock.updateAllotment(poolId, roomId, allotmentId, draft);
  return apiRequest(roomPath(poolId, roomId, `/allot/${encodeURIComponent(allotmentId)}`), {
    method: "PATCH",
    body,
    schema: bedAllotmentSchema,
  });
}

export async function unassignGuest(poolId: string, roomId: string, allotmentId: string) {
  if (USE_MOCK_API) return mock.unassignGuest(allotmentId);
  await apiRequest(roomPath(poolId, roomId, `/allot/${encodeURIComponent(allotmentId)}`), {
    method: "DELETE",
    schema: z.unknown(),
  });
}

export async function getSelfStay(signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.getSelf();
  return apiRequest("/accommodation/me", { schema: selfStatusSchema, signal });
}

export async function requestStay(draft: StayRequestDraft) {
  const body = { check_in_at: draft.checkInAt, check_out_at: draft.checkOutAt };
  if (USE_MOCK_API) return mock.requestStay(body);
  return apiRequest("/accommodation/request", {
    method: "POST",
    body,
    schema: selfStatusSchema,
  });
}

const MOCK_KEY = "convene.mock-stay.v1";
const now = () => new Date().toISOString();
const invalid = (message: string) =>
  new ApiError({ failure: "invalid", status: 400, serverMessage: message });
const notFound = () => new ApiError({ failure: "not-found", status: 404 });

function loadPools(): Pool[] {
  try {
    const raw = localStorage.getItem(MOCK_KEY);
    if (raw) return poolListSchema.parse(JSON.parse(raw));
  } catch {
    /* seed */
  }
  const seeded = seedPools();
  savePools(seeded);
  return seeded;
}

function savePools(pools: Pool[]) {
  localStorage.setItem(MOCK_KEY, JSON.stringify(pools));
}

function recompute(pool: Pool): Pool {
  const rooms = pool.rooms.map((r) => {
    const occupied = activeAllotments(r).length;
    return {
      ...r,
      sharing: r.capacity > 1,
      available_beds: Math.max(0, r.capacity - occupied),
    };
  });
  const capacity = rooms.reduce((n, r) => n + r.capacity, 0);
  const allotted_count = rooms.reduce((n, r) => n + activeAllotments(r).length, 0);
  return {
    ...pool,
    rooms,
    capacity,
    allotted_count,
    status: derivePoolStatus(capacity, allotted_count),
    updated_at: now(),
  };
}

function seedPools(): Pool[] {
  const window = defaultStayWindow();
  const northId = "mock-pool-north";
  const southId = "mock-pool-south";
  const north: Pool = recompute({
    id: northId,
    org_id: "0198c2d1-0000-7000-8000-000000000003",
    name: "North Residency",
    location: "North campus · Gate 2",
    status: "READY",
    capacity: 0,
    allotted_count: 0,
    rooms: [
      {
        id: "mock-room-n101",
        pool_id: northId,
        number: "N-101",
        floor: "Ground",
        room_type: "TWIN",
        capacity: 2,
        gender: "FEMALE",
        ac: true,
        attached_bathroom: true,
        sharing: true,
        notes: "Quiet wing",
        allotments: [
          {
            id: "mock-allot-1",
            room_id: "mock-room-n101",
            user_id: "mock-guest-1",
            guest_name: "Ananya Rao",
            guest_email: "ananya@example.com",
            guest_gender: "FEMALE",
            status: "CONFIRMED",
            source: "STAFF",
            registration_transaction_ids: [],
            notes: null,
            check_in_at: window.checkInAt,
            check_out_at: window.checkOutAt,
            allotted_at: now(),
          },
        ],
        created_at: now(),
        updated_at: now(),
      },
      {
        id: "mock-room-n102",
        pool_id: northId,
        number: "N-102",
        floor: "Ground",
        room_type: "TWIN",
        capacity: 2,
        gender: "MALE",
        ac: false,
        attached_bathroom: true,
        sharing: true,
        allotments: [],
        created_at: now(),
        updated_at: now(),
      },
    ],
    created_at: now(),
    updated_at: now(),
  });
  const south: Pool = recompute({
    id: southId,
    org_id: "0198c2d1-0000-7000-8000-000000000003",
    name: "South Guest House",
    location: "South quad",
    status: "READY",
    capacity: 0,
    allotted_count: 0,
    rooms: [
      {
        id: "mock-room-s201",
        pool_id: southId,
        number: "S-201",
        floor: "2",
        room_type: "SINGLE",
        capacity: 1,
        gender: "MALE",
        ac: true,
        attached_bathroom: true,
        sharing: false,
        allotments: [
          {
            id: "mock-allot-2",
            room_id: "mock-room-s201",
            guest_name: "Ravi Menon",
            guest_email: "ravi@example.com",
            guest_gender: "MALE",
            status: "CONFIRMED",
            source: "STAFF",
            registration_transaction_ids: [],
            check_in_at: window.checkInAt,
            check_out_at: window.checkOutAt,
            allotted_at: now(),
          },
        ],
        created_at: now(),
        updated_at: now(),
      },
    ],
    created_at: now(),
    updated_at: now(),
  });
  return [north, south];
}

let selfState: SelfStatus = { state: "NOT_REQUESTED" };

const mock = {
  async listAssignCandidates() {
    const window = defaultStayWindow();
    return [
      {
        email: "org@example.com",
        name: "Org Lead",
        category: "Organizer",
        complimentary_stay: {
          check_in_at: window.checkInAt,
          check_out_at: window.checkOutAt,
        },
      },
      {
        email: "ada@example.com",
        name: "Ada Lovelace",
        category: "Paper Authors (ACM)",
        complimentary_stay: null,
      },
    ];
  },
  async listPools() {
    return loadPools();
  },
  async getPool(id: string) {
    const pool = loadPools().find((p) => p.id === id);
    if (!pool) throw notFound();
    return pool;
  },
  async createPool(body: { name: string; location: string }) {
    const pools = loadPools();
    const created = recompute({
      id: `mock-pool-${crypto.randomUUID().slice(0, 8)}`,
      name: body.name,
      location: body.location,
      status: "READY",
      capacity: 0,
      allotted_count: 0,
      rooms: [],
      created_at: now(),
      updated_at: now(),
    });
    savePools([created, ...pools]);
    return created;
  },
  async updatePool(id: string, body: { name?: string; location?: string }) {
    const pools = loadPools();
    const index = pools.findIndex((p) => p.id === id);
    if (index < 0) throw notFound();
    const current = pools[index]!;
    const next = recompute({
      ...current,
      name: body.name ?? current.name,
      location: body.location ?? current.location,
    });
    pools[index] = next;
    savePools(pools);
    return next;
  },
  async deletePool(id: string) {
    savePools(loadPools().filter((p) => p.id !== id));
  },
  async listRooms(poolId: string) {
    return (await this.getPool(poolId)).rooms;
  },
  async getRoom(poolId: string, roomId: string) {
    const pool = await this.getPool(poolId);
    const room = pool.rooms.find((r) => r.id === roomId);
    if (!room) throw notFound();
    return room;
  },
  async createRoom(
    poolId: string,
    body: {
      number: string;
      floor: string;
      room_type: string;
      capacity: number;
      gender: string;
      ac: boolean;
      attached_bathroom: boolean;
      notes: string | null;
    },
  ) {
    const pools = loadPools();
    const index = pools.findIndex((p) => p.id === poolId);
    if (index < 0) throw notFound();
    const room: Room = {
      id: `mock-room-${crypto.randomUUID().slice(0, 8)}`,
      pool_id: poolId,
      number: body.number,
      floor: body.floor,
      room_type: body.room_type as Room["room_type"],
      capacity: body.capacity,
      gender: body.gender as Room["gender"],
      ac: body.ac,
      attached_bathroom: body.attached_bathroom,
      sharing: body.capacity > 1,
      notes: body.notes,
      allotments: [],
      available_beds: body.capacity,
      created_at: now(),
      updated_at: now(),
    };
    const pool = pools[index]!;
    pools[index] = recompute({ ...pool, rooms: [...pool.rooms, room] });
    savePools(pools);
    return room;
  },
  async updateRoom(
    poolId: string,
    roomId: string,
    body: {
      number?: string;
      floor?: string;
      room_type?: string;
      capacity?: number;
      gender?: string;
      ac?: boolean;
      attached_bathroom?: boolean;
      notes?: string | null;
    },
  ) {
    const pools = loadPools();
    const pIndex = pools.findIndex((p) => p.id === poolId);
    if (pIndex < 0) throw notFound();
    const pool = pools[pIndex]!;
    const rIndex = pool.rooms.findIndex((r) => r.id === roomId);
    if (rIndex < 0) throw notFound();
    const current = pool.rooms[rIndex]!;
    const capacity = body.capacity ?? current.capacity;
    const occupied = activeAllotments(current).length;
    if (capacity < occupied) {
      throw invalid("Capacity can't be below current guests.");
    }
    const room: Room = {
      ...current,
      number: body.number ?? current.number,
      floor: body.floor ?? current.floor,
      room_type: (body.room_type as Room["room_type"]) ?? current.room_type,
      capacity,
      gender: (body.gender as Room["gender"]) ?? current.gender,
      ac: body.ac ?? current.ac,
      attached_bathroom: body.attached_bathroom ?? current.attached_bathroom,
      sharing: capacity > 1,
      notes: body.notes === undefined ? current.notes : body.notes,
      updated_at: now(),
    };
    const rooms = [...pool.rooms];
    rooms[rIndex] = room;
    pools[pIndex] = recompute({ ...pool, rooms });
    savePools(pools);
    return { ...room, available_beds: capacity - activeAllotments(room).length };
  },
  async deleteRoom(poolId: string, roomId: string) {
    const pools = loadPools();
    const pIndex = pools.findIndex((p) => p.id === poolId);
    if (pIndex < 0) throw notFound();
    const pool = pools[pIndex]!;
    const room = pool.rooms.find((r) => r.id === roomId);
    if (!room) throw notFound();
    if (activeAllotments(room).length) throw invalid("Unassign guests before deleting the room.");
    pools[pIndex] = recompute({
      ...pool,
      rooms: pool.rooms.filter((r) => r.id !== roomId),
    });
    savePools(pools);
  },
  async moveRoom(sourcePoolId: string, roomId: string, destPoolId: string) {
    const pools = loadPools();
    const sourceIndex = pools.findIndex((p) => p.id === sourcePoolId);
    const destIndex = pools.findIndex((p) => p.id === destPoolId);
    if (sourceIndex < 0 || destIndex < 0) throw notFound();
    const source = pools[sourceIndex]!;
    const dest = pools[destIndex]!;
    const roomIndex = source.rooms.findIndex((r) => r.id === roomId);
    if (roomIndex < 0) throw notFound();
    const room = source.rooms[roomIndex]!;
    if (sourcePoolId === destPoolId) {
      return { ...room, available_beds: availableBeds(room) };
    }
    if (dest.rooms.some((r) => r.number.toLowerCase() === room.number.toLowerCase())) {
      throw new ApiError({
        failure: "conflict",
        status: 409,
        serverMessage: `Pool already has a room numbered ${room.number}.`,
      });
    }
    const moved: Room = {
      ...room,
      pool_id: destPoolId,
      updated_at: now(),
    };
    pools[sourceIndex] = recompute({
      ...source,
      rooms: source.rooms.filter((r) => r.id !== roomId),
    });
    pools[destIndex] = recompute({
      ...dest,
      rooms: [...dest.rooms, moved],
    });
    savePools(pools);
    return { ...moved, available_beds: availableBeds(moved) };
  },
  async allotGuest(
    poolId: string,
    roomId: string,
    body: {
      guest_name: string;
      guest_email: string;
      notes: string | null;
      check_in_at: string;
      check_out_at: string;
    },
  ) {
    const pools = loadPools();
    const pIndex = pools.findIndex((p) => p.id === poolId);
    if (pIndex < 0) throw notFound();
    const pool = pools[pIndex]!;
    const rIndex = pool.rooms.findIndex((r) => r.id === roomId);
    if (rIndex < 0) throw notFound();
    const room = pool.rooms[rIndex]!;
    const occupied = activeAllotments(room);
    if (occupied.length >= room.capacity) throw invalid("Room is full.");
    if (occupied.some((a) => a.guest_email === body.guest_email)) {
      throw invalid("That email is already in this room.");
    }
    const isNew = !body.guest_email.endsWith("@example.com");
    const allotment: BedAllotment = {
      id: `mock-allot-${crypto.randomUUID().slice(0, 8)}`,
      room_id: roomId,
      user_id: `mock-user-${crypto.randomUUID().slice(0, 8)}`,
      guest_name: body.guest_name,
      guest_email: body.guest_email,
      guest_gender: room.gender,
      status: "CONFIRMED",
      source: "STAFF",
      registration_transaction_ids: [],
      notes: body.notes,
      check_in_at: body.check_in_at,
      check_out_at: body.check_out_at,
      allotted_at: now(),
      provisional_password: isNew ? "StayTemp!23" : null,
    };
    const rooms = [...pool.rooms];
    rooms[rIndex] = { ...room, allotments: [...room.allotments, allotment] };
    pools[pIndex] = recompute({ ...pool, rooms });
    savePools(pools);
    if (selfState.state === "REQUESTED") {
      selfState = {
        state: "ALLOTTED",
        pool_name: pool.name,
        room_number: room.number,
        allotment_id: allotment.id,
        check_in_at: allotment.check_in_at,
        check_out_at: allotment.check_out_at,
      };
    }
    return allotment;
  },
  async updateAllotment(
    poolId: string,
    roomId: string,
    allotmentId: string,
    draft: BedAllotUpdate,
  ) {
    const pools = loadPools();
    const sourcePoolIndex = pools.findIndex((pool) => pool.id === poolId);
    if (sourcePoolIndex < 0) throw notFound();
    const sourcePool = pools[sourcePoolIndex]!;
    const sourceRoomIndex = sourcePool.rooms.findIndex((room) => room.id === roomId);
    if (sourceRoomIndex < 0) throw notFound();
    const sourceRoom = sourcePool.rooms[sourceRoomIndex]!;
    const current = sourceRoom.allotments.find((allotment) => allotment.id === allotmentId);
    if (!current) throw notFound();

    const destRoomId = draft.roomId || roomId;
    let destPoolIndex = sourcePoolIndex;
    let destRoomIndex = sourceRoomIndex;
    if (destRoomId !== roomId) {
      let found = false;
      for (let p = 0; p < pools.length; p++) {
        const r = pools[p]!.rooms.findIndex((room) => room.id === destRoomId);
        if (r >= 0) {
          destPoolIndex = p;
          destRoomIndex = r;
          found = true;
          break;
        }
      }
      if (!found) throw notFound();
    }
    const destPool = pools[destPoolIndex]!;
    const destRoom = destPool.rooms[destRoomIndex]!;
    const checkIn = draft.checkInAt ?? current.check_in_at;
    const checkOut = draft.checkOutAt ?? current.check_out_at;
    if (new Date(checkOut) <= new Date(checkIn)) {
      throw invalid("Check-out has to be after check-in.");
    }
    const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
      new Date(aStart) < new Date(bEnd) && new Date(bStart) < new Date(aEnd);
    const clashes = activeAllotments(destRoom).filter(
      (allotment) =>
        allotment.id !== allotmentId &&
        overlaps(checkIn, checkOut, allotment.check_in_at, allotment.check_out_at),
    );
    if (clashes.length >= destRoom.capacity) {
      throw new ApiError({
        failure: "conflict",
        status: 409,
        serverMessage: "room is at capacity for the requested dates",
        data: {
          clashing_allotments: clashes.map((allotment) => ({
            id: allotment.id,
            guest_name: allotment.guest_name,
            guest_email: allotment.guest_email,
            check_in_at: allotment.check_in_at,
            check_out_at: allotment.check_out_at,
          })),
        },
      });
    }

    const roomChanged = destRoom.id !== sourceRoom.id;
    const extended = new Date(checkOut) > new Date(current.check_out_at);
    const shortened = new Date(checkOut) < new Date(current.check_out_at);
    const upgraded = destRoom.ac && !sourceRoom.ac;
    const type =
      draft.amendmentType ??
      (roomChanged && extended && upgraded
        ? "EXTENDED_AND_UPGRADED"
        : roomChanged && upgraded
          ? "UPGRADED"
          : roomChanged
            ? "MOVED"
            : extended
              ? "EXTENDED"
              : shortened
                ? "SHORTENED"
                : "UPDATED");
    const amendment = {
      id: `mock-amend-${crypto.randomUUID().slice(0, 8)}`,
      type,
      reason: draft.amendmentReason?.trim() || null,
      message:
        roomChanged
          ? `Room ${sourceRoom.number} -> ${destRoom.number}`
          : `Stay updated on ${destRoom.number}`,
      from_room_id: sourceRoom.id,
      from_room_number: sourceRoom.number,
      to_room_id: destRoom.id,
      to_room_number: destRoom.number,
      from_check_in_at: current.check_in_at,
      to_check_in_at: checkIn,
      from_check_out_at: current.check_out_at,
      to_check_out_at: checkOut,
      transaction_id: null,
      amount: null,
      actor_type: "STAFF" as const,
      actor_name: "Desk",
      actor_email: "desk@example.com",
      created_at: now(),
    };
    const next: BedAllotment = {
      ...current,
      room_id: destRoom.id,
      notes: draft.notes === undefined ? current.notes : draft.notes?.trim() || null,
      check_in_at: checkIn,
      check_out_at: checkOut,
      latest_amendment: amendment,
      amendments: [amendment, ...(current.amendments ?? [])],
    };
    if (destPoolIndex === sourcePoolIndex && destRoomIndex === sourceRoomIndex) {
      const rooms = [...sourcePool.rooms];
      rooms[sourceRoomIndex] = {
        ...sourceRoom,
        allotments: sourceRoom.allotments.map((allotment) =>
          allotment.id === allotmentId ? next : allotment,
        ),
      };
      pools[sourcePoolIndex] = recompute({ ...sourcePool, rooms });
    } else {
      const sourceRooms = [...sourcePool.rooms];
      sourceRooms[sourceRoomIndex] = {
        ...sourceRoom,
        allotments: sourceRoom.allotments.filter((allotment) => allotment.id !== allotmentId),
      };
      pools[sourcePoolIndex] = recompute({ ...sourcePool, rooms: sourceRooms });
      const movedPool = pools[destPoolIndex]!;
      const movedRoom = movedPool.rooms[destRoomIndex]!;
      const destRooms = [...movedPool.rooms];
      destRooms[destRoomIndex] = {
        ...movedRoom,
        allotments: [...movedRoom.allotments, next],
      };
      pools[destPoolIndex] = recompute({ ...movedPool, rooms: destRooms });
    }
    savePools(pools);
    return next;
  },
  async unassignGuest(allotmentId: string) {
    const pools = loadPools();
    for (let pIndex = 0; pIndex < pools.length; pIndex++) {
      const pool = pools[pIndex]!;
      for (let rIndex = 0; rIndex < pool.rooms.length; rIndex++) {
        const room = pool.rooms[rIndex]!;
        if (!room.allotments.some((a) => a.id === allotmentId)) continue;
        const rooms = [...pool.rooms];
        rooms[rIndex] = {
          ...room,
          allotments: room.allotments.filter((a) => a.id !== allotmentId),
        };
        pools[pIndex] = recompute({ ...pool, rooms });
        savePools(pools);
        if (selfState.allotment_id === allotmentId) {
          selfState = { state: "NOT_REQUESTED" };
        }
        return;
      }
    }
    throw notFound();
  },
  async getSelf() {
    return selfState;
  },
  async requestStay(body: { check_in_at: string; check_out_at: string }) {
    if (selfState.state !== "NOT_REQUESTED") {
      throw invalid("You already have a stay request or room.");
    }
    selfState = {
      state: "REQUESTED",
      check_in_at: body.check_in_at,
      check_out_at: body.check_out_at,
    };
    return selfState;
  },
};
