"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Pause, Play, RotateCcw, Undo2, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/display";
import { cn } from "@/lib/utils";
import { liveScore } from "@/features/analytics/domain/stats";
import type { LiveEvent } from "../schemas";
import { deviceId, readQueue, readVoids, writeQueue, writeVoids } from "../queue";
import { recordEvents, voidEvent } from "../server/actions";

export type RosterPlayer = { athleteId: string; cap: number; name: string; isGoalkeeper: boolean; isStarter: boolean };
export type LoggedEvent = LiveEvent & { voided_at: string | null; pending?: boolean };

type Situation = "even" | "man_up" | "man_down" | "counterattack" | "penalty";

/** What a button records, and which taps it still needs. */
type ActionDef = {
  key: string;
  side: "own" | "opponent";
  type: LiveEvent["type"];
  outcome?: LiveEvent["shot_outcome"];
  /** our player who performs it (actor) */
  needsActor?: boolean;
  /** our player in the secondary role (drew the exclusion / blocked the shot) */
  needsSecondary?: boolean;
  /** offer an optional assist after the shooter */
  assist?: boolean;
  /** offer an optional shot location */
  location?: boolean;
  tone: "success" | "info" | "neutral" | "warning" | "danger";
};

const OWN: ActionDef[] = [
  { key: "goal", side: "own", type: "shot", outcome: "goal", needsActor: true, assist: true, location: true, tone: "success" },
  { key: "saved", side: "own", type: "shot", outcome: "saved", needsActor: true, location: true, tone: "info" },
  { key: "missed", side: "own", type: "shot", outcome: "missed", needsActor: true, location: true, tone: "neutral" },
  { key: "blocked", side: "own", type: "shot", outcome: "blocked", needsActor: true, location: true, tone: "neutral" },
  { key: "steal", side: "own", type: "steal", needsActor: true, tone: "success" },
  { key: "turnover", side: "own", type: "turnover", needsActor: true, tone: "warning" },
  { key: "exclusion", side: "own", type: "exclusion", needsActor: true, tone: "danger" },
  { key: "exclusionEarned", side: "opponent", type: "exclusion", needsSecondary: true, tone: "success" },
  { key: "penaltyEarned", side: "opponent", type: "penalty_foul", needsSecondary: true, tone: "success" },
  { key: "timeout", side: "own", type: "timeout", tone: "neutral" },
];
const OPP: ActionDef[] = [
  { key: "oppGoal", side: "opponent", type: "shot", outcome: "goal", location: true, tone: "danger" },
  { key: "oppSaved", side: "opponent", type: "shot", outcome: "saved", location: true, tone: "info" },
  { key: "oppMissed", side: "opponent", type: "shot", outcome: "missed", location: true, tone: "neutral" },
  {
    key: "oppBlocked",
    side: "opponent",
    type: "shot",
    outcome: "blocked",
    needsSecondary: true,
    location: true,
    tone: "neutral",
  },
  { key: "oppTimeout", side: "opponent", type: "timeout", tone: "neutral" },
];
const SITUATIONS: Situation[] = ["even", "man_up", "man_down", "counterattack", "penalty"];
const toneClass: Record<ActionDef["tone"], string> = {
  success: "border-success/40 bg-success/10 text-success",
  info: "border-info/40 bg-info/10 text-info",
  neutral: "border-border bg-surface text-foreground",
  warning: "border-warning/40 bg-warning/10 text-warning",
  danger: "border-danger/40 bg-danger/10 text-danger",
};

type Step =
  | { kind: "idle" }
  | { kind: "actor" | "secondary" | "assist" | "goalkeeper"; def: ActionDef | null; draft: Partial<LiveEvent> }
  | { kind: "location"; def: ActionDef; draft: Partial<LiveEvent> };

export function LivePad({
  matchId,
  roster,
  initialEvents,
  periods,
  periodSeconds,
  opponentName,
  poolLength,
}: {
  matchId: string;
  roster: RosterPlayer[];
  initialEvents: LoggedEvent[];
  periods: number;
  periodSeconds: number;
  opponentName: string;
  poolLength: number;
}) {
  const t = useTranslations("live");
  const tc = useTranslations();
  // Client-only component (see live-pad-loader): restore events still queued on this device.
  const [events, setEvents] = useState<LoggedEvent[]>(() => {
    const known = new Set(initialEvents.map((e) => e.id));
    const queued = readQueue(matchId).filter((q) => !known.has(q.id));
    return [...initialEvents, ...queued.map((q) => ({ ...q, voided_at: null, pending: true }))];
  });
  const [period, setPeriod] = useState(() => initialEvents.reduce((m, e) => Math.max(m, e.period), 1));
  const [clock, setClock] = useState(periodSeconds);
  const [running, setRunning] = useState(false);
  const [situation, setSituation] = useState<Situation>("even");
  const [goalkeeper, setGoalkeeper] = useState<string | null>(
    () => roster.find((p) => p.isGoalkeeper && p.isStarter)?.athleteId ?? roster.find((p) => p.isGoalkeeper)?.athleteId ?? null,
  );
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const syncing = useRef(false);
  const [nudge, setNudge] = useState(0);
  const device = useRef<string>("unknown");

  const byId = useMemo(() => new Map(roster.map((p) => [p.athleteId, p])), [roster]);
  const score = liveScore(events);

  // ------------------------------------------------------------ queue & sync
  /**
   * Sends queued events, then queued undos (voids). Runs one at a time, so an
   * undo is never applied before the event it cancels has been stored.
   */
  const sync = useCallback(async () => {
    if (syncing.current) return;
    const queue = readQueue(matchId);
    const voids = readVoids(matchId);
    setPendingCount(queue.length + voids.length);
    if (queue.length === 0 && voids.length === 0) return;
    syncing.current = true;
    try {
      if (queue.length > 0) {
        const r = await recordEvents(queue);
        if (r.ok) {
          const sentIds = new Set(queue.map((e) => e.id));
          // Keep anything queued while the request was in flight.
          writeQueue(
            matchId,
            readQueue(matchId).filter((e) => !sentIds.has(e.id)),
          );
          setEvents((evs) => evs.map((e) => (sentIds.has(e.id) ? { ...e, pending: false } : e)));
          setOnline(true);
          setError(null);
        } else {
          if (r.error === "forbidden" || r.error === "inconsistent" || r.error === "validation") setError(r.error);
          return;
        }
      }
      for (const id of readVoids(matchId)) {
        if (readQueue(matchId).some((e) => e.id === id)) continue; // event not stored yet
        const r = await voidEvent(id, "undo");
        // notFound = already voided or never stored: nothing left to do
        if (r.ok || r.error === "notFound")
          writeVoids(
            matchId,
            readVoids(matchId).filter((v) => v !== id),
          );
        else break;
      }
      const left = readQueue(matchId).length + readVoids(matchId).length;
      setPendingCount(left);
      // Items queued while this send was in flight: send them right away.
      if (left > 0) setNudge((n) => n + 1);
    } catch {
      setOnline(false); // network failure: keep the queues and retry
    } finally {
      syncing.current = false;
    }
  }, [matchId]);
  useEffect(() => {
    if (nudge === 0) return;
    const id = window.setTimeout(() => void sync(), 300);
    return () => window.clearTimeout(id);
  }, [nudge, sync]);

  useEffect(() => {
    device.current = deviceId();
    const first = window.setTimeout(() => void sync(), 0);
    const onOnline = () => {
      setOnline(true);
      void sync();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const id = window.setInterval(() => void sync(), 8000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.clearInterval(id);
      window.clearTimeout(first);
    };
  }, [matchId, sync]);

  // ------------------------------------------------------------------ clock
  // The clock ticks only while running and above zero (it stops at 0:00).
  const ticking = running && clock > 0;
  useEffect(() => {
    if (!ticking) return;
    const id = window.setInterval(() => setClock((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [ticking]);
  const changePeriod = (p: number) => {
    setPeriod(p);
    setClock(periodSeconds);
    setRunning(false);
  };

  // ----------------------------------------------------------------- record
  const commit = (draft: Partial<LiveEvent>) => {
    const ev: LiveEvent = {
      id: crypto.randomUUID(),
      match_id: matchId,
      period,
      clock_seconds: period === 9 ? null : clock,
      side: draft.side!,
      type: draft.type!,
      actor_athlete_id: draft.actor_athlete_id ?? null,
      secondary_athlete_id: draft.secondary_athlete_id ?? null,
      goalkeeper_athlete_id: draft.goalkeeper_athlete_id ?? null,
      shot_outcome: draft.shot_outcome ?? null,
      situation: draft.type === "shot" || draft.type === "exclusion" ? (period === 9 ? "penalty" : situation) : null,
      location_x: draft.location_x ?? null,
      location_y: draft.location_y ?? null,
      device_id: device.current,
      client_created_at: new Date().toISOString(),
    };
    writeQueue(matchId, [...readQueue(matchId), ev]);
    setEvents((evs) => [...evs, { ...ev, voided_at: null, pending: true }]);
    setPendingCount((n) => n + 1);
    setStep({ kind: "idle" });
    if (ev.type === "shot" || ev.type === "exclusion") setSituation("even");
    void sync();
  };

  const start = (def: ActionDef) => {
    setError(null);
    const draft: Partial<LiveEvent> = { side: def.side, type: def.type, shot_outcome: def.outcome ?? null };
    if (def.side === "opponent" && def.type === "shot") draft.goalkeeper_athlete_id = goalkeeper;
    if (def.needsActor) return setStep({ kind: "actor", def, draft });
    if (def.needsSecondary) return setStep({ kind: "secondary", def, draft });
    if (def.location) return setStep({ kind: "location", def, draft });
    commit(draft);
  };

  const pickPlayer = (athleteId: string | null) => {
    if (step.kind === "idle" || step.kind === "location") return;
    if (step.kind === "goalkeeper") {
      if (!athleteId) return setStep({ kind: "idle" });
      setGoalkeeper(athleteId);
      commit({ side: "own", type: "goalkeeper_change", actor_athlete_id: athleteId });
      return;
    }
    const def = step.def!;
    const draft = { ...step.draft };
    if (step.kind === "actor") draft.actor_athlete_id = athleteId;
    if (step.kind === "secondary") draft.secondary_athlete_id = athleteId;
    if (step.kind === "assist") draft.secondary_athlete_id = athleteId;
    if (step.kind === "actor" && def.assist) return setStep({ kind: "assist", def, draft });
    if (def.location) return setStep({ kind: "location", def, draft });
    commit(draft);
  };

  const undo = () => {
    const last = [...events].reverse().find((e) => !e.voided_at);
    if (!last) return;
    const queue = readQueue(matchId);
    if (queue.some((q) => q.id === last.id) && !syncing.current) {
      // Never sent: just drop it.
      writeQueue(
        matchId,
        queue.filter((q) => q.id !== last.id),
      );
      setPendingCount((n) => Math.max(0, n - 1));
      setEvents((evs) => evs.filter((e) => e.id !== last.id));
      return;
    }
    // Possibly on the server already: queue a void (sent after the event itself).
    writeVoids(matchId, [...readVoids(matchId), last.id]);
    setEvents((evs) => evs.map((e) => (e.id === last.id ? { ...e, voided_at: new Date().toISOString() } : e)));
    void sync();
  };

  // ------------------------------------------------------------------ render
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const periodLabel = (p: number) =>
    p === 9 ? t("shootout") : p > periods ? t("overtime", { n: p - periods }) : t("period", { n: p });
  const describe = (e: LoggedEvent) => {
    const who = (id: string | null) => (id ? `#${byId.get(id)?.cap ?? "?"}` : "");
    const key =
      e.type === "shot"
        ? e.side === "own"
          ? { goal: "goal", saved: "saved", missed: "missed", post: "missed", blocked: "blocked" }[e.shot_outcome!]
          : { goal: "oppGoal", saved: "oppSaved", missed: "oppMissed", post: "oppMissed", blocked: "oppBlocked" }[e.shot_outcome!]
        : e.type === "exclusion"
          ? e.side === "own"
            ? "exclusion"
            : "exclusionEarned"
          : e.type === "penalty_foul"
            ? "penaltyEarned"
            : e.type === "timeout"
              ? e.side === "own"
                ? "timeout"
                : "oppTimeout"
              : e.type === "goalkeeper_change"
                ? "goalkeeperChange"
                : e.type;
    const parts = [t(`action.${key}` as "action.goal"), who(e.actor_athlete_id)];
    if (e.secondary_athlete_id)
      parts.push(
        e.type === "shot" && e.side === "own"
          ? `(${t("assistShort")} ${who(e.secondary_athlete_id)})`
          : who(e.secondary_athlete_id),
      );
    if (e.situation && e.situation !== "even") parts.push(`· ${t(`situation.${e.situation}`)}`);
    return parts.filter(Boolean).join(" ");
  };

  const choosing = step.kind === "actor" || step.kind === "secondary" || step.kind === "assist" || step.kind === "goalkeeper";
  const prompt =
    step.kind === "actor"
      ? t("pickActor")
      : step.kind === "secondary"
        ? step.def?.key === "oppBlocked"
          ? t("pickBlocker")
          : t("pickDrawer")
        : step.kind === "assist"
          ? t("pickAssist")
          : step.kind === "goalkeeper"
            ? t("pickGoalkeeper")
            : step.kind === "location"
              ? t("pickLocation")
              : t("pickAction");

  return (
    <div className="flex flex-col gap-3 select-none">
      {/* Score & clock */}
      <div className="bg-primary-deep flex flex-wrap items-center justify-between gap-3 rounded-lg p-3 text-white">
        <div className="tabular text-2xl font-bold sm:text-3xl" aria-live="polite">
          ΝΟΒ {score.own} – {score.opp} <span className="text-base font-medium text-white/80">{opponentName}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t("periodLabel")}
            value={period}
            onChange={(e) => changePeriod(Number(e.target.value))}
            className="h-11 rounded-md border border-white/30 bg-white/10 px-2 text-white [&>option]:text-black"
          >
            {[...Array.from({ length: Math.min(8, periods + 2) }, (_, i) => i + 1), 9].map((p) => (
              <option key={p} value={p}>
                {periodLabel(p)}
              </option>
            ))}
          </select>
          <span className="tabular w-16 text-center text-2xl font-semibold" aria-label={t("clock")}>
            {mmss(clock)}
          </span>
          <Button
            size="icon"
            variant="secondary"
            aria-label={ticking ? t("pauseClock") : t("startClock")}
            onClick={() => setRunning(!ticking)}
          >
            {ticking ? <Pause /> : <Play />}
          </Button>
          <Button size="icon" variant="secondary" aria-label={t("resetClock")} onClick={() => setClock(periodSeconds)}>
            <RotateCcw />
          </Button>
          <Badge tone={online && pendingCount === 0 ? "success" : "warning"} className="h-8">
            {online ? <Wifi className="size-3" aria-hidden /> : <WifiOff className="size-3" aria-hidden />}
            {pendingCount === 0 ? t("synced") : t("pending", { count: pendingCount })}
          </Badge>
        </div>
      </div>
      {error ? <Alert tone="danger">{tc(`errors.${error}` as "errors.unexpected")}</Alert> : null}

      {/* Situation */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("situationLabel")}>
        <span className="text-muted-foreground text-sm">{t("situationLabel")}:</span>
        {SITUATIONS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={situation === s}
            onClick={() => setSituation(s)}
            className={cn(
              "h-11 rounded-md border px-3 text-sm font-medium",
              situation === s ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
            )}
          >
            {t(`situation.${s}`)}
          </button>
        ))}
      </div>

      <p className="text-sm font-medium" role="status">
        {prompt}
      </p>

      <div className="grid gap-3 lg:grid-cols-[1.3fr_1fr]">
        {/* Actions or player picker */}
        <div className="flex flex-col gap-3">
          {step.kind === "idle" ? (
            <>
              <div>
                <p className="text-muted-foreground mb-1 text-xs">ΝΟΒ</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                  {OWN.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => start(d)}
                      className={cn(
                        "min-h-16 rounded-lg border-2 px-2 text-base font-semibold active:scale-[0.98]",
                        toneClass[d.tone],
                      )}
                    >
                      {t(`action.${d.key}` as "action.goal")}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-muted-foreground mb-1 text-xs">{opponentName}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                  {OPP.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => start(d)}
                      className={cn(
                        "min-h-16 rounded-lg border-2 px-2 text-base font-semibold active:scale-[0.98]",
                        toneClass[d.tone],
                      )}
                    >
                      {t(`action.${d.key}` as "action.goal")}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setStep({ kind: "goalkeeper", def: null, draft: {} })}
                    className={cn("min-h-16 rounded-lg border-2 px-2 text-sm font-semibold", toneClass.neutral)}
                  >
                    {t("action.goalkeeperChange")}
                    <span className="text-muted-foreground block text-xs">
                      {goalkeeper ? `#${byId.get(goalkeeper)?.cap}` : "—"}
                    </span>
                  </button>
                </div>
              </div>
            </>
          ) : null}

          {choosing ? (
            <div>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 xl:grid-cols-7">
                {roster
                  .filter((p) => (step.kind === "goalkeeper" ? p.isGoalkeeper : true))
                  .filter((p) => !(step.kind === "assist" && p.athleteId === step.draft.actor_athlete_id))
                  .map((p) => (
                    <button
                      key={p.athleteId}
                      type="button"
                      onClick={() => pickPlayer(p.athleteId)}
                      aria-label={`#${p.cap} ${p.name}`}
                      className={cn(
                        "flex min-h-16 flex-col items-center justify-center rounded-lg border-2 active:scale-[0.98]",
                        p.isGoalkeeper ? "border-danger bg-danger/10" : "border-primary/40 bg-primary/5",
                      )}
                    >
                      <span className="tabular text-2xl font-bold">{p.cap}</span>
                      <span className="max-w-full truncate px-1 text-[11px]">{p.name.split(" ")[0]}</span>
                    </button>
                  ))}
              </div>
              <div className="mt-2 flex gap-2">
                {step.kind === "assist" ? (
                  <Button variant="secondary" onClick={() => pickPlayer(null)}>
                    {t("noAssist")}
                  </Button>
                ) : null}
                <Button variant="ghost" onClick={() => setStep({ kind: "idle" })}>
                  {tc("common.cancel")}
                </Button>
              </div>
            </div>
          ) : null}

          {step.kind === "location" ? (
            <div>
              <ShotLocationPicker
                length={poolLength}
                attackRight={step.def.side === "own"}
                onPick={(x, y) => commit({ ...step.draft, location_x: x, location_y: y })}
              />
              <div className="mt-2 flex gap-2">
                <Button variant="secondary" onClick={() => commit(step.draft)}>
                  {t("skipLocation")}
                </Button>
                <Button variant="ghost" onClick={() => setStep({ kind: "idle" })}>
                  {tc("common.cancel")}
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Event log */}
        <div className="border-border flex max-h-[60vh] flex-col rounded-lg border">
          <div className="border-border flex items-center justify-between border-b p-2">
            <span className="text-sm font-medium">{t("log")}</span>
            <Button size="sm" variant="outline" onClick={undo} disabled={!events.some((e) => !e.voided_at)}>
              <Undo2 aria-hidden /> {t("undo")}
            </Button>
          </div>
          <ol className="flex-1 overflow-auto text-sm" aria-live="polite">
            {[...events].reverse().map((e) => (
              <li
                key={e.id}
                className={cn(
                  "border-border flex items-center gap-2 border-b px-2 py-1.5",
                  e.voided_at && "text-muted-foreground line-through",
                )}
              >
                <span className="tabular text-muted-foreground w-20 shrink-0 text-xs">
                  {e.period === 9 ? t("shootout") : `${e.period}′`} {e.clock_seconds != null ? mmss(e.clock_seconds) : ""}
                </span>
                <span className={cn("flex-1", e.side === "opponent" && "text-danger")}>{describe(e)}</span>
                {e.pending ? <span className="text-warning text-xs">●</span> : null}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

/** Tap where the shot was taken (half pool towards the attacked goal), metres from centre. */
function ShotLocationPicker({
  length,
  attackRight,
  onPick,
}: {
  length: number;
  attackRight: boolean;
  onPick: (x: number, y: number) => void;
}) {
  const t = useTranslations("live");
  const half = length / 2;
  const w = 20;
  const vbW = half + 1;
  // x in metres: attacked goal at +half (own attack) or -half (opponent attack, mirrored).
  return (
    <svg
      viewBox={`0 0 ${vbW} ${w}`}
      className="w-full max-w-xl cursor-crosshair rounded-md"
      role="img"
      aria-label={t("pickLocation")}
      onClick={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * vbW;
        const py = ((e.clientY - r.top) / r.height) * w;
        const xm = Math.max(0, Math.min(half, px)); // 0 = halfway line, half = goal line
        const ym = Math.max(-w / 2, Math.min(w / 2, py - w / 2));
        onPick(Number((attackRight ? xm : -xm).toFixed(2)), Number((attackRight ? ym : -ym).toFixed(2)));
      }}
    >
      <rect x={0} y={0} width={vbW} height={w} fill="#1f78b4" />
      {[
        [half - 6, "#43a047"],
        [half - 5, "#fdd835"],
        [half - 2, "#e53935"],
        [half, "#fff"],
      ].map(([x, c]) => (
        <line key={String(x)} x1={x as number} x2={x as number} y1={0} y2={w} stroke={c as string} strokeWidth={0.12} />
      ))}
      <line x1={0} x2={0} y1={0} y2={w} stroke="#fff" strokeWidth={0.2} strokeDasharray="0.5 0.3" />
      <rect x={half} y={w / 2 - 1.5} width={0.5} height={3} fill="none" stroke="#fff" strokeWidth={0.12} />
    </svg>
  );
}
