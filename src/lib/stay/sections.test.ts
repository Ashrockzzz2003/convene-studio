import { describe, expect, it } from "vitest";
import {
  allotmentGuestCategoryLabel,
  deskStats,
  assignCandidateTypes,
  filterAssignCandidates,
  sortAssignCandidates,
  filterPoolRooms,
  filterRooms,
  findStaffForAllotment,
  flattenPoolRooms,
  groupPoolRooms,
  groupPoolsByUrgency,
  matchesPool,
  openBeds,
  poolDisplayName,
  roomCategoryLabel,
  sortPoolRooms,
  sortRooms,
} from "@/lib/stay/sections";
import type { Pool, Room } from "@/lib/stay/types";
import { availableBeds, derivePoolStatus } from "@/lib/stay/types";

function room(partial: Partial<Room> & Pick<Room, "id" | "number">): Room {
  const capacity = partial.capacity ?? 2;
  const { sharing: sharingOverride, ...rest } = partial;
  return {
    pool_id: "p1",
    floor: "1",
    room_type: "TWIN",
    gender: "MALE",
    ac: false,
    attached_bathroom: true,
    allotments: [],
    ...rest,
    capacity,
    sharing: sharingOverride ?? capacity > 1,
  };
}

function pool(partial: Partial<Pool> & Pick<Pool, "id" | "name" | "status">): Pool {
  return {
    location: "Campus",
    capacity: 0,
    allotted_count: 0,
    rooms: [],
    ...partial,
  };
}

describe("stay sections", () => {
  it("derives pool status from occupancy", () => {
    expect(derivePoolStatus(10, 0)).toBe("READY");
    expect(derivePoolStatus(10, 7)).toBe("FILLING_FAST");
    expect(derivePoolStatus(10, 10)).toBe("FULL");
  });

  it("groups pools by urgency with open beds first inside a group", () => {
    const pools = [
      pool({ id: "a", name: "A", status: "READY", capacity: 10, allotted_count: 2 }),
      pool({ id: "b", name: "B", status: "FILLING_FAST", capacity: 10, allotted_count: 8 }),
      pool({ id: "c", name: "C", status: "FULL", capacity: 4, allotted_count: 4 }),
      pool({ id: "d", name: "D", status: "READY", capacity: 10, allotted_count: 0 }),
    ];
    const groups = groupPoolsByUrgency(pools);
    expect(groups.map((g) => g.status)).toEqual(["FILLING_FAST", "READY", "FULL"]);
    expect(groups[1]!.items.map((p) => p.id)).toEqual(["d", "a"]);
  });

  it("matches pool search against name, location, and room number", () => {
    const item = pool({
      id: "1",
      name: "North Residency",
      status: "READY",
      location: "Gate 2",
      rooms: [room({ id: "r1", number: "N-101" })],
    });
    expect(matchesPool(item, "north")).toBe(true);
    expect(matchesPool(item, "gate")).toBe(true);
    expect(matchesPool(item, "n-101")).toBe(true);
    expect(matchesPool(item, "south")).toBe(false);
  });

  it("sorts rooms with open beds before full", () => {
    const rooms = [
      room({
        id: "full",
        number: "102",
        capacity: 1,
        allotments: [
          {
            id: "a1",
            room_id: "full",
            guest_name: "A",
            guest_email: "a@x.com",
            status: "CONFIRMED",
            source: "STAFF",
            registration_transaction_ids: [],
            check_in_at: "",
            check_out_at: "",
            allotted_at: "",
          },
        ],
      }),
      room({ id: "open", number: "101", capacity: 2 }),
    ];
    expect(sortRooms(rooms).map((r) => r.id)).toEqual(["open", "full"]);
    expect(availableBeds(rooms[1]!)).toBe(2);
    expect(availableBeds(rooms[0]!)).toBe(0);
  });

  it("formats room category for lists", () => {
    expect(
      roomCategoryLabel(
        room({
          id: "r",
          number: "1",
          gender: "FEMALE",
          ac: true,
          attached_bathroom: false,
          capacity: 2,
        }),
      ),
    ).toBe("Girls · Shared · AC · Shared bath");
  });

  it("resolves guest category from the people directory", () => {
    const staff = [
      {
        id: "u1",
        name: "Ananya Rao",
        email: "ananya@example.com",
        type: "faculty" as const,
        conference_role: "PAPER_AUTHOR" as const,
        affiliation: null,
        is_general_admin: false,
        is_platform_administrator: false,
        demo_password: false,
        orgs: [],
      },
    ];
    expect(
      allotmentGuestCategoryLabel(
        findStaffForAllotment(staff, {
          guest_email: "ananya@example.com",
        })!,
      ),
    ).toBe("Faculty · Paper author");
    expect(
      findStaffForAllotment(staff, {
        user_id: "u1",
        guest_email: "other@example.com",
      })?.email,
    ).toBe("ananya@example.com");
    expect(
      findStaffForAllotment(staff, {
        guest_email: "missing@example.com",
      }),
    ).toBeUndefined();
  });

  it("filters rooms by category and openness", () => {
    const rooms = [
      room({
        id: "g-ac",
        number: "1",
        gender: "FEMALE",
        ac: true,
        attached_bathroom: true,
        capacity: 2,
        available_beds: 1,
      }),
      room({
        id: "b-non",
        number: "2",
        gender: "MALE",
        ac: false,
        attached_bathroom: false,
        capacity: 1,
        available_beds: 0,
      }),
    ];
    expect(filterRooms(rooms, { gender: "FEMALE" }).map((r) => r.id)).toEqual(["g-ac"]);
    expect(filterRooms(rooms, { ac: false, openOnly: false }).map((r) => r.id)).toEqual(["b-non"]);
    expect(filterRooms(rooms, { sharing: false }).map((r) => r.id)).toEqual(["b-non"]);
  });

  it("flattens and filters rooms across pools", () => {
    const north = pool({
      id: "north",
      name: "North Residency",
      status: "READY",
      location: "Gate 2",
      rooms: [
        room({ id: "n1", number: "N-101", pool_id: "north", gender: "FEMALE", available_beds: 1 }),
      ],
    });
    const south = pool({
      id: "south",
      name: "South Guest House",
      status: "READY",
      location: "South quad",
      rooms: [
        room({ id: "s1", number: "S-201", pool_id: "south", gender: "MALE", available_beds: 0 }),
      ],
    });
    const flat = flattenPoolRooms([north, south]);
    expect(flat.map((i) => i.room.id)).toEqual(["n1", "s1"]);
    expect(filterPoolRooms(flat, { poolId: "north" }).map((i) => i.room.id)).toEqual(["n1"]);
    expect(filterPoolRooms(flat, {}, "south").map((i) => i.room.id)).toEqual(["s1"]);
    expect(filterPoolRooms(flat, {}, "gate").map((i) => i.room.id)).toEqual(["n1"]);
    expect(sortPoolRooms(flat).map((i) => i.room.id)).toEqual(["n1", "s1"]);
    expect(groupPoolRooms(sortPoolRooms(flat)).map((g) => g.pool.id)).toEqual([
      "north",
      "south",
    ]);
    expect(poolDisplayName("Smoke Hostel 1791098266")).toBe("Smoke Hostel");
  });

  it("searches rooms by allotted guest name or email", () => {
    const north = pool({
      id: "north",
      name: "North",
      status: "READY",
      rooms: [
        room({
          id: "n1",
          number: "N-101",
          pool_id: "north",
          allotments: [
            {
              id: "a1",
              room_id: "n1",
              guest_name: "Ananya Rao",
              guest_email: "ananya@example.com",
              status: "CONFIRMED",
              source: "STAFF",
              registration_transaction_ids: [],
              check_in_at: "",
              check_out_at: "",
              allotted_at: "",
            },
          ],
        }),
        room({ id: "n2", number: "N-102", pool_id: "north" }),
      ],
    });
    const flat = flattenPoolRooms([north]);
    expect(filterPoolRooms(flat, {}, "ananya").map((i) => i.room.id)).toEqual(["n1"]);
    expect(filterPoolRooms(flat, {}, "example.com").map((i) => i.room.id)).toEqual(["n1"]);
    expect(filterPoolRooms(flat, {}, "n-102").map((i) => i.room.id)).toEqual(["n2"]);
  });

  it("summarizes desk stats", () => {
    const pools = [
      pool({ id: "a", name: "A", status: "READY", capacity: 10, allotted_count: 3 }),
      pool({ id: "b", name: "B", status: "FULL", capacity: 4, allotted_count: 4 }),
      pool({ id: "c", name: "C", status: "FILLING_FAST", capacity: 10, allotted_count: 8 }),
    ];
    expect(openBeds(pools[0]!)).toBe(7);
    expect(deskStats(pools)).toEqual({ pools: 3, openBeds: 9, full: 1, filling: 1 });
  });
});

describe("assign candidates", () => {
  const rows = [
    { email: "zara@x.com", name: "Zara", category: "Organizer" },
    { email: "ada@x.com", name: "Ada Lovelace", category: "Faculty" },
  ];

  it("filters by name or email, and by type", () => {
    expect(filterAssignCandidates(rows, "zara")).toEqual([rows[0]]);
    expect(filterAssignCandidates(rows, "ada")).toEqual([rows[1]]);
    expect(filterAssignCandidates(rows, "", ["Faculty"])).toEqual([rows[1]]);
    expect(filterAssignCandidates(rows, "zara", ["Faculty"])).toEqual([]);
    expect(filterAssignCandidates(rows, "", ["Organizer", "Faculty"])).toEqual(rows);
  });

  it("lists unique types with organizers first", () => {
    expect(assignCandidateTypes([{ ...rows[1]! }, { ...rows[0]! }, { ...rows[1]!, email: "ada2@x.com" }])).toEqual([
      "Organizer",
      "Faculty",
    ]);
  });

  it("sorts organizers first, then by name", () => {
    expect(sortAssignCandidates([...rows].reverse()).map((row) => row.email)).toEqual([
      "zara@x.com",
      "ada@x.com",
    ]);
  });
});
