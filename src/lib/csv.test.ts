import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("adds a BOM and keeps Greek text", () => {
    const csv = toCsv([{ name: "Παπαδοπούλου" }], ["name"]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("Παπαδοπούλου");
  });

  it("neutralises spreadsheet formula injection", () => {
    const csv = toCsv([{ name: '=HYPERLINK("x")' }, { name: "+1" }, { name: "-2" }, { name: "@a" }], ["name"]);
    expect(csv).not.toMatch(/\n=|\n\+|\n-|\n@/);
  });
});
