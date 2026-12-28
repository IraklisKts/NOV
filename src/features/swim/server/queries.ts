import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isoToAthens } from "@/lib/dates";
import type { SwimSession, SwimZone, SwumSet } from "../domain/swum";

const SET_COLUMNS = "position, rounds, reps, distance, zone, variant";

type SetRow = { position: number; rounds: number; reps: number; distance: number; zone: string | null; variant: string };
/** The database checks zone and variant, so the narrower types hold. */
const toSets = (rows: SetRow[]): SwumSet[] =>
  [...rows]
    .sort((a, b) => a.position - b.position)
    .map((r) => ({
      rounds: r.rounds,
      reps: r.reps,
      distance: r.distance,
      zone: r.zone as SwumSet["zone"],
      variant: r.variant as SwumSet["variant"],
    }));

/** Swum sets of one session, in order. */
export async function getSwumSets(sessionId: string): Promise<SwumSet[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("session_swim_sets").select(SET_COLUMNS).eq("session_id", sessionId);
  if (error) throw error;
  return toSets(data ?? []);
}

export type SwimSessionRow = SwimSession & { title: string | null; startsAt: string };

/** Sessions (not cancelled) of a team season starting in [fromIso, toIso), with their swum sets. */
export async function getSwimSessions(teamSeasonId: string, fromIso: string, toIso: string): Promise<SwimSessionRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .select(`id, title, starts_at, ends_at, intensity, sets:session_swim_sets(${SET_COLUMNS})`)
    .eq("team_season_id", teamSeasonId)
    .neq("status", "cancelled")
    .gte("starts_at", fromIso)
    .lt("starts_at", toIso)
    .order("starts_at");
  if (error) throw error;
  return (data ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    startsAt: s.starts_at,
    date: isoToAthens(s.starts_at).date,
    minutes: Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000),
    intensity: s.intensity,
    sets: toSets(s.sets ?? []),
  }));
}

/** Names of the club's intensity zones (Z1 → "Αποκατάσταση"), from the training_zones table. */
export async function getZoneNames(organizationId: string, locale: string): Promise<Partial<Record<SwimZone, string>>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_zones")
    .select("code, name_el, name_en")
    .eq("organization_id", organizationId);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((z) => [z.code, locale === "en" ? z.name_en : z.name_el]));
}
