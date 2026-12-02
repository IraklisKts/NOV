import { describe, expect, it } from "vitest";
import { parseAthleteRows, parseDate } from "./csv-import";

describe("parseDate", () => {
  it("accepts ISO and Greek day/month/year formats", () => {
    expect(parseDate("2010-3-4")).toBe("2010-03-04");
    expect(parseDate("04/03/2010")).toBe("2010-03-04");
    expect(parseDate("4.3.2010")).toBe("2010-03-04");
    expect(parseDate("03-04-10")).toBeNull();
  });
});

describe("parseAthleteRows", () => {
  it("reads the export format (English headers and codes)", () => {
    const r = parseAthleteRows([
      {
        last_name: "Αλεξίου",
        first_name: "Δανάη",
        date_of_birth: "2010-03-14",
        position: "goalkeeper",
        cap_number: "1",
        status: "active",
        roster_role: "regular",
      },
    ]);
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toEqual({
      first_name: "Δανάη",
      last_name: "Αλεξίου",
      date_of_birth: "2010-03-14",
      position: "goalkeeper",
      cap_number: 1,
      status: "active",
      roster_role: "regular",
    });
  });

  it("reads Greek headers and Greek labels, with defaults for status and role", () => {
    const r = parseAthleteRows([
      { Επώνυμο: "Δημάκη", Όνομα: "Ιφιγένεια", "Ημερομηνία γέννησης": "09/01/2010", Θέση: "Κέντρο", Σκούφος: "" },
    ]);
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({
      position: "centre_forward",
      date_of_birth: "2010-01-09",
      cap_number: null,
      status: "active",
      roster_role: "regular",
    });
  });

  it("ignores columns outside the minimised field list", () => {
    const r = parseAthleteRows([
      { first_name: "Α", last_name: "Β", date_of_birth: "2010-01-01", position: "wing", AMKA: "12345678901", address: "x" },
    ]);
    expect(r.rows[0]).not.toHaveProperty("AMKA");
    expect(Object.keys(r.rows[0]).sort()).toEqual([
      "cap_number",
      "date_of_birth",
      "first_name",
      "last_name",
      "position",
      "roster_role",
      "status",
    ]);
  });

  it("reports each invalid row with its line number and fields", () => {
    const r = parseAthleteRows([
      { first_name: "", last_name: "Β", date_of_birth: "2010-01-01", position: "wing" },
      { first_name: "Γ", last_name: "Δ", date_of_birth: "31/31/2010", position: "striker", cap_number: "120" },
    ]);
    expect(r.rows).toEqual([]);
    expect(r.errors[0]).toEqual({ line: 2, errors: ["first_name"] });
    expect(r.errors[1].line).toBe(3);
    expect(r.errors[1].errors).toEqual(expect.arrayContaining(["position", "date_of_birth", "cap_number"]));
  });

  it("flags the same athlete twice in one file", () => {
    const row = { first_name: "Ελένη", last_name: "Ζ", date_of_birth: "2011-02-02", position: "wing" };
    const r = parseAthleteRows([row, { ...row, first_name: "ελενη" }]);
    expect(r.rows).toHaveLength(1);
    expect(r.errors).toEqual([{ line: 3, errors: ["duplicate_in_file"] }]);
  });
});
