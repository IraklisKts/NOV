"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { Alert, Badge, Card, CardTitle, CapToken } from "@/components/ui/display";
import { Checkbox, Field, Textarea } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";
import { validatePlan, type CompetitionRules, type PlanIssue, type PlanPlayer } from "../domain/match-plan";
import { finalizeMatchPlan, reopenMatchPlan, saveMatchPlan, saveMatchPlanVersion } from "../server/actions";

export type AvailableAthlete = {
  athleteId: string;
  name: string;
  position: string;
  dateOfBirth: string;
  status: PlanPlayer["status"];
  defaultCap: number | null;
};

type Props = {
  matchId: string;
  planId: string | null;
  planStatus: "draft" | "final" | null;
  versionName?: string;
  rules: CompetitionRules;
  available: AvailableAthlete[];
  initialPlayers: { athleteId: string; capNumber: number | null; isStarter: boolean; isGoalkeeper: boolean }[];
  initialPreMatchNotes: string;
  initialOpponentNotes: string;
  canEdit: boolean;
  canFinalize: boolean;
};

export function MatchPrepEditor(props: Props) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const byId = useMemo(() => new Map(props.available.map((a) => [a.athleteId, a])), [props.available]);

  const [selected, setSelected] = useState(props.initialPlayers.filter((p) => byId.has(p.athleteId)));
  const [preNotes, setPreNotes] = useState(props.initialPreMatchNotes);
  const [oppNotes, setOppNotes] = useState(props.initialOpponentNotes);
  const [versionName, setVersionName] = useState(props.versionName ?? "");
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [serverIssues, setServerIssues] = useState<{ errors: PlanIssue[]; warnings: PlanIssue[] } | null>(null);

  const isFinal = props.planStatus === "final";
  const editable = props.canEdit && !isFinal;

  const planPlayers: PlanPlayer[] = selected.map((p) => {
    const a = byId.get(p.athleteId)!;
    return { ...p, name: a.name, dateOfBirth: a.dateOfBirth, status: a.status };
  });
  const issues = serverIssues ?? validatePlan(planPlayers, props.rules);
  const starters = planPlayers.filter((p) => p.isStarter);
  const subs = planPlayers.filter((p) => !p.isStarter);
  const notSelected = props.available.filter((a) => !selected.some((s) => s.athleteId === a.athleteId));

  const change = (fn: (prev: typeof selected) => typeof selected) => {
    setSelected(fn);
    setDirty(true);
    setServerIssues(null);
    setMessage(null);
  };
  const add = (a: AvailableAthlete) =>
    change((prev) => [
      ...prev,
      { athleteId: a.athleteId, capNumber: a.defaultCap, isStarter: false, isGoalkeeper: a.position === "goalkeeper" },
    ]);
  const update = (id: string, patch: Partial<(typeof selected)[number]>) =>
    change((prev) => prev.map((p) => (p.athleteId === id ? { ...p, ...patch } : p)));

  const issueText = (i: PlanIssue) => {
    const { code, ...params } = i;
    if (code === "outside_birth_years") {
      params.from = params.from ?? "–";
      params.to = params.to ?? "–";
    }
    if (Array.isArray(params.caps)) params.caps = params.caps.join(", ");
    if (typeof params.status === "string") params.status = t(`athleteStatus.${params.status}` as "athleteStatus.active");
    return t(`prep.issue.${code}` as "prep.issue.roster_too_small", params as Record<string, string | number>);
  };

  /** Saves the selected version, or creates version 1 when the match has no plan yet. */
  const persist = () => {
    const players = selected.map((p) => ({
      athlete_id: p.athleteId,
      cap_number: p.capNumber,
      is_starter: p.isStarter,
      is_goalkeeper: p.isGoalkeeper,
    }));
    return props.planId
      ? saveMatchPlanVersion({
          plan_id: props.planId,
          name: versionName,
          pre_match_notes: preNotes,
          opponent_notes: oppNotes,
          players,
        })
      : saveMatchPlan({ match_id: props.matchId, pre_match_notes: preNotes, opponent_notes: oppNotes, players });
  };

  const leaveGuard = useLeaveGuard({
    when: dirty && editable,
    onSave: async () => {
      const r = await persist();
      if (r.ok) setDirty(false);
      return r.ok;
    },
  });

  const save = () =>
    start(async () => {
      setMessage(null);
      const r = await persist();
      if (!r.ok) return setMessage({ tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") });
      setDirty(false);
      setMessage({ tone: "success", text: t("common.saved") });
      router.refresh();
    });

  const finalize = () =>
    start(async () => {
      setMessage(null);
      // Save current edits first, then let the database validate and finalise.
      const saved = await persist();
      if (!saved.ok) return setMessage({ tone: "danger", text: t(`errors.${saved.error}` as "errors.unexpected") });
      setDirty(false);
      const r = await finalizeMatchPlan(props.matchId, saved.data.planId);
      if (!r.ok) return setMessage({ tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") });
      setServerIssues({ errors: r.data.errors, warnings: r.data.warnings });
      setMessage(
        r.data.finalized ? { tone: "success", text: t("prep.finalized") } : { tone: "danger", text: t("prep.notFinalized") },
      );
      router.refresh();
    });

  const reopen = () =>
    start(async () => {
      if (!props.planId) return;
      const r = await reopenMatchPlan(props.matchId, props.planId);
      if (!r.ok) return setMessage({ tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") });
      setServerIssues(null);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-6">
      {leaveGuard}
      {/* Status & actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone={isFinal ? "success" : "neutral"}>
            {isFinal ? <Lock className="size-3" aria-hidden /> : null}
            {isFinal ? t("prep.final") : props.planStatus ? t("prep.draft") : t("matches.noPlan")}
          </Badge>
          <span className="tabular text-muted-foreground">
            {t("prep.matchRoster")}: {t("prep.rosterCount", { count: selected.length, max: props.rules.roster_max })}
          </span>
          <span className="tabular text-muted-foreground">
            {t("prep.startingSeven", { count: starters.length, required: props.rules.field_players + 1 })}
          </span>
          {dirty ? <Badge tone="warning">{t("prep.unsaved")}</Badge> : null}
          {props.planId ? (
            <input
              aria-label={t("prep.versionName")}
              placeholder={t("prep.versionName")}
              value={versionName}
              maxLength={80}
              disabled={!editable}
              onChange={(e) => {
                setVersionName(e.target.value);
                setDirty(true);
              }}
              className="border-border bg-background h-8 w-44 rounded-md border px-2 text-sm"
            />
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {editable ? (
            <>
              <Button variant="secondary" onClick={save} disabled={pending}>
                {pending ? t("common.saving") : t("prep.saveDraft")}
              </Button>
              {props.canFinalize ? (
                <Button onClick={finalize} disabled={pending}>
                  {t("prep.finalize")}
                </Button>
              ) : null}
            </>
          ) : null}
          {isFinal && props.canFinalize ? (
            <Button variant="outline" onClick={reopen} disabled={pending}>
              {t("prep.reopen")}
            </Button>
          ) : null}
        </div>
      </div>
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
      {isFinal ? <Alert tone="info">{t("prep.finalNote")}</Alert> : null}
      {editable && !props.canFinalize ? <p className="text-muted-foreground text-xs">{t("prep.onlyHeadCoach")}</p> : null}

      {/* Validation */}
      {issues.errors.length > 0 ? (
        <Alert tone="danger" title={t("prep.errorsTitle")}>
          <ul className="list-disc pl-5">
            {issues.errors.map((i, idx) => (
              <li key={idx}>{issueText(i)}</li>
            ))}
          </ul>
        </Alert>
      ) : (
        <Alert tone="success">{t("prep.allGood")}</Alert>
      )}
      {issues.warnings.length > 0 ? (
        <Alert tone="warning" title={t("prep.warningsTitle")}>
          <ul className="list-disc pl-5">
            {issues.warnings.map((i, idx) => (
              <li key={idx}>{issueText(i)}</li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        {/* Available athletes */}
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <CardTitle className="mb-0">{t("prep.available")}</CardTitle>
            {editable && notSelected.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => notSelected.forEach(add)}>
                {t("prep.addAll")}
              </Button>
            ) : null}
          </div>
          <ul className="flex flex-col gap-1">
            {notSelected.map((a) => (
              <li key={a.athleteId}>
                <button
                  type="button"
                  disabled={!editable}
                  onClick={() => add(a)}
                  className="hover:bg-surface flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left text-sm disabled:cursor-default disabled:hover:bg-transparent"
                >
                  <CapToken number={a.defaultCap} goalkeeper={a.position === "goalkeeper"} />
                  <span className="flex-1">
                    {a.name}
                    {a.status !== "active" ? (
                      <Badge tone="warning" className="ml-2">
                        {t(`athleteStatus.${a.status}`)}
                      </Badge>
                    ) : null}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {t(`positionsShort.${a.position}` as "positionsShort.driver")}
                  </span>
                  {editable ? <Plus className="text-primary size-4" aria-hidden /> : null}
                </button>
              </li>
            ))}
          </ul>
        </Card>

        {/* Match roster */}
        <Card>
          <CardTitle>{t("prep.matchRoster")}</CardTitle>
          {[
            { label: t("prep.starters"), rows: starters },
            { label: t("prep.substitutes"), rows: subs },
          ].map((group) => (
            <div key={group.label} className="mb-4">
              <p className="text-muted-foreground mb-2 text-xs font-medium">
                {group.label} ({group.rows.length})
              </p>
              <ul className="divide-border border-border flex flex-col divide-y rounded-md border">
                {group.rows.map((p) => (
                  <li key={p.athleteId} className="flex flex-wrap items-center gap-3 p-2">
                    <label className="flex items-center gap-1 text-xs">
                      <span className="sr-only">{t("prep.cap")}</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={props.rules.cap_number_min}
                        max={props.rules.cap_number_max}
                        value={p.capNumber ?? ""}
                        disabled={!editable}
                        aria-label={`${t("prep.cap")} — ${p.name}`}
                        onChange={(e) =>
                          update(p.athleteId, { capNumber: e.target.value === "" ? null : Number(e.target.value) })
                        }
                        className={cn(
                          "tabular h-11 w-14 rounded-full border text-center text-sm font-semibold",
                          p.isGoalkeeper
                            ? "border-danger bg-danger text-white"
                            : "border-primary bg-primary text-primary-foreground",
                        )}
                      />
                    </label>
                    <span className="min-w-32 flex-1 text-sm">{p.name}</span>
                    <label className="flex items-center gap-1.5 text-xs">
                      <Checkbox
                        checked={p.isStarter}
                        disabled={!editable}
                        onChange={(e) => update(p.athleteId, { isStarter: e.target.checked })}
                      />
                      {t("prep.starter")}
                    </label>
                    <label className="flex items-center gap-1.5 text-xs">
                      <Checkbox
                        checked={p.isGoalkeeper}
                        disabled={!editable}
                        onChange={(e) => update(p.athleteId, { isGoalkeeper: e.target.checked })}
                      />
                      {t("prep.goalkeeper")}
                    </label>
                    {editable ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${t("common.remove")} — ${p.name}`}
                        onClick={() => change((prev) => prev.filter((x) => x.athleteId !== p.athleteId))}
                      >
                        <X />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <Field label={t("prep.opponentInfo")} htmlFor="opponent_notes">
            <Textarea
              id="opponent_notes"
              className="min-h-36"
              placeholder={t("prep.opponentNotesPlaceholder")}
              value={oppNotes}
              disabled={!editable}
              maxLength={10000}
              onChange={(e) => {
                setOppNotes(e.target.value);
                setDirty(true);
              }}
            />
          </Field>
        </Card>
        <Card>
          <Field label={t("prep.preMatchNotes")} htmlFor="pre_match_notes">
            <Textarea
              id="pre_match_notes"
              className="min-h-36"
              placeholder={t("prep.preMatchNotesPlaceholder")}
              value={preNotes}
              disabled={!editable}
              maxLength={10000}
              onChange={(e) => {
                setPreNotes(e.target.value);
                setDirty(true);
              }}
            />
          </Field>
        </Card>
      </div>
    </div>
  );
}
