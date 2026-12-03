import { createServerClient } from "@supabase/ssr";
import { getTranslations } from "next-intl/server";
import type { Database } from "@/types/database.types";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";
import { defaultLocale, isLocale } from "@/i18n/config";
import { buildIcs } from "@/features/calendar/domain/ics";

/**
 * Private iCal feed: /calendar/<token>.ics[?lang=en]
 *
 * Calendar apps poll this without a session, so the request is authorised by
 * the secret token alone, checked inside the database by the security-definer
 * function `calendar_feed` (anon role, no cookies). It returns team schedule
 * data only. An unknown or revoked token gets an empty calendar, which looks the
 * same as a valid link with no events (nothing to probe; tokens are 256-bit).
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const token = raw.replace(/\.ics$/i, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(token)) return new Response("Not found", { status: 404 });

  const lang = new URL(request.url).searchParams.get("lang");
  const locale = isLocale(lang) ? lang : defaultLocale;

  const supabase = createServerClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    cookies: { getAll: () => [], setAll: () => {} },
  });
  const { data: feed, error: feedError } = await supabase.rpc("calendar_feed", { p_token: token });
  if (feedError) return new Response("Unavailable", { status: 503 });

  const t = await getTranslations({ locale, namespace: "calendar" });
  const events = (feed ?? []).map((e) => ({
    uid: `${e.kind}-${e.id}@nov-waterpolo`,
    start: e.starts_at,
    end: e.ends_at,
    summary:
      e.kind === "match"
        ? t("matchSummary", { team: e.team, opponent: e.title ?? "" })
        : t("trainingSummary", { team: e.team, title: e.title ?? t("training") }),
    location: e.location,
    cancelled: e.status === "cancelled" || e.status === "postponed",
    updated: e.updated_at,
  }));

  return new Response(buildIcs(t("calendarName"), events), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="nov-waterpolo.ics"',
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}
