import { describe, expect, it } from "vitest";
import { buildIcs, icsDate, icsEscape, icsFold } from "./ics";

describe("ics", () => {
  it("formats UTC dates", () => {
    expect(icsDate("2026-12-03T16:30:00+02:00")).toBe("20261203T143000Z");
  });

  it("escapes text values", () => {
    expect(icsEscape("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });

  it("folds long lines by UTF-8 octets without splitting characters", () => {
    const line = `SUMMARY:${"Προπόνηση ".repeat(10)}`;
    const folded = icsFold(line);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  });

  it("builds a calendar with cancelled events", () => {
    const ics = buildIcs(
      "ΝΟΒ",
      [
        {
          uid: "training-1@nov",
          start: "2026-12-04T15:00:00Z",
          end: "2026-12-04T16:30:00Z",
          summary: "Κορασίδες: Προπόνηση",
          location: "Κολυμβητήριο Βουλιαγμένης",
          cancelled: true,
          updated: "2026-12-01T09:00:00Z",
        },
      ],
      "2026-12-03T10:00:00Z",
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261204T150000Z\r\n");
    expect(ics).toContain("DTSTAMP:20261203T100000Z\r\n");
    expect(ics).toContain("STATUS:CANCELLED\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
