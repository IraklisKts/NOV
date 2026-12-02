import Papa from "papaparse";

/**
 * Builds a CSV string with a UTF-8 BOM (so Excel opens Greek text correctly).
 * Cells starting with = + - @ are prefixed to prevent CSV formula injection.
 */
export function toCsv(rows: Record<string, string | number | null | undefined>[], columns: string[]): string {
  const safe = rows.map((r) =>
    Object.fromEntries(
      columns.map((c) => {
        const v = r[c];
        const s = v == null ? "" : String(v);
        return [c, /^[=+\-@\t\r]/.test(s) ? `'${s}` : s];
      }),
    ),
  );
  return "﻿" + Papa.unparse(safe, { columns });
}

export function csvResponse(csv: string, filename: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
