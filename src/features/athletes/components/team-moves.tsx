"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRightLeft, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Checkbox, Select } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import { addAthletesToTeam, moveAthletesToTeam } from "../server/actions";
import { ROSTER_ROLES } from "../schemas";

type Other = {
  id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  position: string;
  teams: { assignmentId: string; teamSeasonId: string; label: string }[];
};

/**
 * Builds a roster from athletes of other teams in one go. "Add" keeps them in their
 * other team as well (an athlete can play in several teams); "Move" takes them out of
 * the team they are listed under from today on (history is kept).
 */
export function TeamPicker({ teamSeasonId, teamName, athletes }: { teamSeasonId: string; teamName: string; athletes: Other[] }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"add" | "move">("add");
  const [role, setRole] = useState<(typeof ROSTER_ROLES)[number]>("regular");
  // key = athleteId (add) or athleteId|assignmentId (move, per source team)
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  // One row per athlete and current team; athletes without a team are listed once
  const groups = useMemo(() => {
    const map = new Map<string, { label: string; rows: { key: string; athlete: Other; assignmentId: string | null }[] }>();
    const noTeam = t("team.noTeam");
    for (const a of athletes) {
      const sources = a.teams.length ? a.teams : [null];
      for (const s of sources) {
        const label = s?.label ?? noTeam;
        if (!map.has(label)) map.set(label, { label, rows: [] });
        map
          .get(label)!
          .rows.push({ key: s ? `${a.id}|${s.assignmentId}` : a.id, athlete: a, assignmentId: s?.assignmentId ?? null });
      }
    }
    return [...map.values()].sort((x, y) =>
      x.label === noTeam ? 1 : y.label === noTeam ? -1 : x.label.localeCompare(y.label, "el"),
    );
  }, [athletes, t]);

  const allRows = groups.flatMap((g) => g.rows);
  const chosen = allRows.filter((r) => selected.has(r.key) && (mode === "add" || r.assignmentId));
  const athleteIds = [...new Set(chosen.map((r) => r.athlete.id))];
  const toggle = (key: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(key);
      else n.delete(key);
      return n;
    });

  const submit = () =>
    start(async () => {
      setMessage(null);
      if (mode === "move" && !window.confirm(t("team.moveConfirm", { count: chosen.length, team: teamName }))) return;
      const r =
        mode === "add"
          ? await addAthletesToTeam(teamSeasonId, athleteIds, role)
          : await moveAthletesToTeam(
              chosen.map((c) => c.assignmentId!),
              teamSeasonId,
            );
      if (!r.ok) {
        setMessage({ tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") });
        return;
      }
      const count = "added" in r.data ? r.data.added : r.data.moved;
      setMessage({ tone: "success", text: t(mode === "add" ? "team.added" : "team.moved", { count }) });
      setSelected(new Set());
      router.refresh();
    });

  if (athletes.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground text-xs">{t("team.pickerHelp")}</p>
      <div role="radiogroup" aria-label={t("team.addOrMove")} className="flex flex-wrap gap-2">
        {(["add", "move"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm",
              mode === m ? "border-primary bg-primary/10 text-primary font-medium" : "border-border hover:bg-surface",
            )}
          >
            {m === "add" ? <UserPlus className="size-4" aria-hidden /> : <ArrowRightLeft className="size-4" aria-hidden />}
            {t(m === "add" ? "team.modeAdd" : "team.modeMove")}
          </button>
        ))}
      </div>

      <div className="flex max-h-[28rem] flex-col gap-3 overflow-y-auto">
        {groups.map((g) => {
          const selectable = g.rows.filter((r) => mode === "add" || r.assignmentId);
          const allOn = selectable.length > 0 && selectable.every((r) => selected.has(r.key));
          return (
            <fieldset key={g.label} className="border-border rounded-md border p-2" disabled={selectable.length === 0}>
              <legend className="flex items-center gap-2 px-1 text-sm font-medium">
                {g.label}
                {selectable.length ? (
                  <button
                    type="button"
                    className="text-primary text-xs font-normal hover:underline"
                    onClick={() => selectable.forEach((r) => toggle(r.key, !allOn))}
                  >
                    {allOn ? t("team.selectNone") : t("team.selectAll")}
                  </button>
                ) : (
                  <span className="text-muted-foreground text-xs font-normal">{t("team.cannotMoveNoTeam")}</span>
                )}
              </legend>
              <ul className="grid gap-1 sm:grid-cols-2">
                {g.rows.map((r) => (
                  <li key={r.key}>
                    <label className="hover:bg-surface flex min-h-9 cursor-pointer items-center gap-2 rounded px-1.5 text-sm">
                      <Checkbox
                        checked={selected.has(r.key)}
                        disabled={mode === "move" && !r.assignmentId}
                        onChange={(e) => toggle(r.key, e.target.checked)}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {r.athlete.first_name} {r.athlete.last_name}
                      </span>
                      <span className="text-muted-foreground tabular text-xs">
                        {r.athlete.date_of_birth.slice(0, 4)} ·{" "}
                        {t(`positionsShort.${r.athlete.position}` as "positionsShort.utility")}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {mode === "add" ? (
          <Select
            aria-label={t("athletes.rosterRole")}
            value={role}
            onChange={(e) => setRole(e.target.value as typeof role)}
            className="sm:w-48"
          >
            {ROSTER_ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`rosterRole.${r}`)}
              </option>
            ))}
          </Select>
        ) : null}
        <Button disabled={pending || chosen.length === 0} onClick={submit}>
          {mode === "add" ? <UserPlus aria-hidden /> : <ArrowRightLeft aria-hidden />}
          {t(mode === "add" ? "team.addN" : "team.moveN", { count: mode === "add" ? athleteIds.length : chosen.length })}
        </Button>
      </div>
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
    </div>
  );
}

/** On an athlete's profile: move one current team assignment to another team in one step. */
export function MoveAssignment({ assignmentId, targets }: { assignmentId: string; targets: { id: string; label: string }[] }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (targets.length === 0) return null;
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex gap-1">
        <Select
          aria-label={t("athletes.moveTo")}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          className="h-8 text-xs"
        >
          <option value="">{t("athletes.moveTo")}…</option>
          {targets.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </Select>
        <Button
          size="sm"
          variant="secondary"
          disabled={!target || pending}
          onClick={() =>
            start(async () => {
              const label = targets.find((x) => x.id === target)?.label ?? "";
              if (!window.confirm(t("athletes.moveConfirm", { team: label }))) return;
              setError(null);
              const r = await moveAthletesToTeam([assignmentId], target);
              if (!r.ok) setError(r.error);
              else {
                setTarget("");
                router.refresh();
              }
            })
          }
        >
          <ArrowRightLeft aria-hidden /> {t("athletes.move")}
        </Button>
      </span>
      {error ? <span className="text-danger text-xs">{t(`errors.${error}` as "errors.unexpected")}</span> : null}
    </span>
  );
}
