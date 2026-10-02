import type { Tone } from "@/components/desk/kit";
import {
  type StatusCategory,
  type StatusTargetType,
  normalizeCategory,
} from "@/lib/status/types";

export function statusTargetLabel(type: StatusTargetType): string {
  switch (type) {
    case "venue":
      return "Venue";
    case "event":
      return "Event";
    case "transport_request":
      return "Cab request";
    case "accommodation_pool":
      return "Pool";
    case "accommodation_room":
      return "Room";
    case "poster":
      return "Poster";
  }
}

export function categoryLabel(category: string): string {
  switch (normalizeCategory(category)) {
    case "INFO":
      return "Info";
    case "WARNING":
      return "Warning";
    case "BLOCKER":
      return "Blocker";
    case "FINANCE":
      return "Finance";
    case "ACCOMMODATION":
      return "Stay";
    case "TRANSPORT":
      return "Transport";
  }
}

export function categoryTone(category: string): Tone {
  switch (normalizeCategory(category)) {
    case "WARNING":
    case "FINANCE":
      return "attention";
    case "BLOCKER":
      return "danger";
    case "INFO":
    case "ACCOMMODATION":
    case "TRANSPORT":
      return "info";
  }
}

/** Suggested default category when posting from a given desk surface. */
export function defaultCategoryForTarget(type: StatusTargetType): StatusCategory {
  switch (type) {
    case "transport_request":
      return "TRANSPORT";
    case "accommodation_pool":
    case "accommodation_room":
      return "ACCOMMODATION";
    case "poster":
    case "venue":
    case "event":
      return "INFO";
  }
}
