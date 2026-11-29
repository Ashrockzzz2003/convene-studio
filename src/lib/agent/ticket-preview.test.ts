import { describe, expect, it } from "vitest";
import {
  indexTicketImagesFromTurns,
  resolveTicketImage,
  ticketIdFromTransportBody,
  ticketImageNameFromTransportBody,
} from "@/lib/agent/ticket-preview";
import type { LiveTurn } from "@/lib/agent/live-runs";

describe("ticket-preview", () => {
  it("reads ticket filename from transport notes", () => {
    expect(
      ticketImageNameFromTransportBody({
        notes: "Flight 6E · Ticket image: 01-aamod-sane.png",
      }),
    ).toBe("01-aamod-sane.png");
    expect(
      ticketImageNameFromTransportBody({
        notes: "Train 12301 · Ticket file: aamod-sane.pdf",
      }),
    ).toBe("aamod-sane.pdf");
    expect(
      ticketIdFromTransportBody({
        notes: "Flight 6E · Ticket image: 01-aamod-sane.png\nTicket id: 0198c2d1-0000-7000-8000-0000000000aa",
      }),
    ).toBe("0198c2d1-0000-7000-8000-0000000000aa");
  });

  it("indexes user-turn attachments by filename", () => {
    const turns: LiveTurn[] = [
      {
        id: "u1",
        role: "user",
        text: "import",
        images: [{ data: "abc", mime_type: "image/png", name: "01-aamod-sane.png" }],
        a2ui: [],
        files: [],
        steps: [],
        followups: [],
      },
    ];
    const index = indexTicketImagesFromTurns(turns);
    expect(resolveTicketImage("01-aamod-sane.png", index)?.data).toBe("abc");
  });
});