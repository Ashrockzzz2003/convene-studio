import { describe, expect, it } from "vitest";
import {
  deskStats,
  groupPoolsByUrgency,
  matchesPool,
  openBeds,
  sortRooms,
} from "@/lib/stay/sections";
import type { Pool, Room } from "@/lib/stay/types";
import { availableBeds, derivePoolStatus } from "@/lib/stay/types";

function room(partial: Partial<Room> & Pick<Room, "id" | "number">): Room {
  return {
    pool_id: "p1",
    floor: "1",
    room_type: "TWIN",
    capacity: 2,
    allotments: [],
    ...partial,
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
