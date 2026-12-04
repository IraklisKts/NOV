type Messages = { [key: string]: string | Messages };

/** Deep-merges `overlay` over `base` (overlay keys must already exist in base). */
export function mergeMessages(base: Messages, overlay: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(overlay)) {
    const b = base[k];
    out[k] = typeof v === "object" && typeof b === "object" ? mergeMessages(b, v) : v;
  }
  return out;
}

/**
 * Greek nouns follow the team: the base catalogue speaks of a women's team (αθλήτριες,
 * the pilot), `el.male.json` overrides those strings for men's and mixed teams.
 */
export function needsMaleOverlay(locale: string, teamGender: string | null | undefined): boolean {
  return locale === "el" && teamGender != null && teamGender !== "female";
}
