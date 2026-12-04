import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import { getOptionalUserContext } from "@/lib/auth/context";
import { defaultLocale, isLocale, LOCALE_COOKIE, TIME_ZONE } from "./config";
import { mergeMessages, needsMaleOverlay } from "./messages";

// Locale comes from a cookie (no locale prefix in URLs): Greek by default,
// English when the user chooses it. See docs/02-architecture.md §10.
export default getRequestConfig(async () => {
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookieLocale) ? cookieLocale : defaultLocale;
  let messages = (await import(`../../messages/${locale}.json`)).default;
  // Masculine Greek wording when the active team is a men's / mixed team.
  const ctx = locale === "el" ? await getOptionalUserContext().catch(() => null) : null;
  if (needsMaleOverlay(locale, ctx?.activeTeamSeason?.teamGender)) {
    messages = mergeMessages(messages, (await import("../../messages/el.male.json")).default);
  }

  return {
    locale,
    timeZone: TIME_ZONE,
    messages,
    formats: {
      dateTime: {
        short: { day: "numeric", month: "short", year: "numeric" },
        weekday: { weekday: "short", day: "numeric", month: "short" },
        long: { weekday: "long", day: "numeric", month: "long", year: "numeric" },
        time: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
        dateTime: { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
      },
    },
  };
});
