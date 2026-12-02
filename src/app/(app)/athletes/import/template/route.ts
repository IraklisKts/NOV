import { csvResponse, toCsv } from "@/lib/csv";

/** Empty import template with the minimised columns and one fictional example row. */
export function GET() {
  const csv = toCsv(
    [
      {
        last_name: "Παράδειγμα",
        first_name: "Συνθετική",
        date_of_birth: "2010-01-31",
        position: "driver",
        cap_number: 4,
        status: "active",
        roster_role: "regular",
      },
    ],
    ["last_name", "first_name", "date_of_birth", "position", "cap_number", "status", "roster_role"],
  );
  return csvResponse(csv, "athletes-template.csv");
}
