/**
 * Uniform result type for Server Actions. Errors carry a translation key
 * (namespace "errors") instead of user-facing text.
 */
export type ActionResult<T = undefined> =
  { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data });

export const fail = (error: string, fieldErrors?: Record<string, string[]>): ActionResult<never> => ({
  ok: false,
  error,
  fieldErrors,
});

/** Maps PostgreSQL / PostgREST error codes to translation keys. */
export function dbErrorKey(error: { code?: string; message?: string } | null): string {
  switch (error?.code) {
    case "42501":
      return "forbidden";
    case "23505":
      return "duplicate";
    case "23514":
      return "inconsistent";
    case "23503":
      return "notFound";
    case "P0002":
      return "notFound";
    default:
      return "unexpected";
  }
}
