import { athleteSchema, POSITIONS, ROSTER_ROLES, ATHLETE_STATUSES } from "../schemas";
import { normalizeSearch } from "@/lib/utils";

/**
 * Parses rows of an athlete CSV into validated import rows.
 * Accepts the export's English headers or Greek headers, position/status as
 * codes or Greek labels, and dates as YYYY-MM-DD or DD/MM/YYYY.
 * Only the minimised pilot fields are read; any other column is ignored.
 */

export type ImportRow = {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  position: (typeof POSITIONS)[number];
  cap_number: number | null;
  status: (typeof ATHLETE_STATUSES)[number];
  roster_role: (typeof ROSTER_ROLES)[number];
};

export type RowError = { line: number; errors: string[] };

const HEADERS: Record<keyof ImportRow, string[]> = {
  first_name: ["first_name", "firstname", "όνομα", "ονομα"],
  last_name: ["last_name", "lastname", "surname", "επώνυμο", "επωνυμο"],
  date_of_birth: ["date_of_birth", "dob", "birth_date", "ημερομηνία γέννησης", "ημερομηνια γεννησης", "γέννηση", "γεννηση"],
  position: ["position", "θέση", "θεση"],
  cap_number: ["cap_number", "cap", "σκούφος", "σκουφος", "αριθμός σκούφου", "αριθμος σκουφου"],
  status: ["status", "κατάσταση", "κατασταση"],
  roster_role: ["roster_role", "ρόλος", "ρολος"],
};

const POSITION_LABELS: Record<string, (typeof POSITIONS)[number]> = {
  τερματοφυλακασ: "goalkeeper",
  τερματοφυλακισσα: "goalkeeper",
  τφ: "goalkeeper",
  gk: "goalkeeper",
  κεντρο: "centre_forward",
  κεντρικη: "centre_forward",
  "αμυντικοσ κεντρου": "centre_back",
  "αμυντικη κεντρου": "centre_back",
  επιθετικη: "driver",
  "επιθετικη (driver)": "driver",
  ακραια: "wing",
  ακροσ: "wing",
  πολυθεσιτισσα: "utility",
  πολυθεσιτησ: "utility",
};

const STATUS_LABELS: Record<string, (typeof ATHLETE_STATUSES)[number]> = {
  ενεργη: "active",
  ενεργοσ: "active",
  τραυματιασ: "injured",
  ανενεργη: "inactive",
  ανενεργοσ: "inactive",
  αποχωρησε: "left_club",
};

const ROLE_LABELS: Record<string, (typeof ROSTER_ROLES)[number]> = {
  "βασικο ροστερ": "regular",
  φιλοξενουμενη: "guest",
  δοκιμαστικη: "trial",
};

function pick(record: Record<string, string>, field: keyof ImportRow): string {
  for (const [key, value] of Object.entries(record)) {
    if (HEADERS[field].includes(normalizeSearch(key)) || HEADERS[field].includes(key.trim().toLowerCase())) {
      return (value ?? "").trim();
    }
  }
  return "";
}

function mapCode<T extends string>(value: string, codes: readonly T[], labels: Record<string, T>): T | null {
  const v = value.trim();
  if (!v) return null;
  if ((codes as readonly string[]).includes(v.toLowerCase())) return v.toLowerCase() as T;
  return labels[normalizeSearch(v)] ?? null;
}

export function parseDate(value: string): string | null {
  const v = value.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(v);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

export function parseAthleteRows(records: Record<string, string>[]): { rows: ImportRow[]; errors: RowError[] } {
  const rows: ImportRow[] = [];
  const errors: RowError[] = [];
  const seen = new Set<string>();

  records.forEach((record, i) => {
    const line = i + 2; // header is line 1
    const rowErrors: string[] = [];
    const positionRaw = pick(record, "position");
    const statusRaw = pick(record, "status");
    const roleRaw = pick(record, "roster_role");
    const capRaw = pick(record, "cap_number");
    const dobRaw = pick(record, "date_of_birth");

    const position = mapCode(positionRaw, POSITIONS, POSITION_LABELS);
    if (!position) rowErrors.push("position");
    const status = statusRaw ? mapCode(statusRaw, ATHLETE_STATUSES, STATUS_LABELS) : "active";
    if (!status) rowErrors.push("status");
    const roster_role = roleRaw ? mapCode(roleRaw, ROSTER_ROLES, ROLE_LABELS) : "regular";
    if (!roster_role) rowErrors.push("roster_role");
    const date_of_birth = parseDate(dobRaw);
    if (!date_of_birth) rowErrors.push("date_of_birth");
    const cap_number = capRaw === "" ? null : Number(capRaw);

    const candidate = {
      first_name: pick(record, "first_name"),
      last_name: pick(record, "last_name"),
      date_of_birth: date_of_birth ?? "",
      position: position ?? "driver",
      default_cap_number: cap_number,
      status: status ?? "active",
    };
    const parsed = athleteSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]) === "default_cap_number" ? "cap_number" : String(issue.path[0]);
        if (!rowErrors.includes(field)) rowErrors.push(field);
      }
    }

    const key = `${normalizeSearch(candidate.first_name)}|${normalizeSearch(candidate.last_name)}|${candidate.date_of_birth}`;
    if (rowErrors.length === 0 && seen.has(key)) rowErrors.push("duplicate_in_file");

    if (rowErrors.length > 0 || !parsed.success) {
      errors.push({ line, errors: rowErrors });
      return;
    }
    seen.add(key);
    rows.push({
      first_name: parsed.data.first_name,
      last_name: parsed.data.last_name,
      date_of_birth: parsed.data.date_of_birth,
      position: parsed.data.position,
      cap_number: parsed.data.default_cap_number,
      status: parsed.data.status,
      roster_role: roster_role!,
    });
  });

  return { rows, errors };
}
