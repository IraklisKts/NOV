"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/display";
import { Select } from "@/components/ui/form-controls";
import { addExistingToRoster, endAssignment, setAthleteArchived } from "../server/actions";
import { ROSTER_ROLES } from "../schemas";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "unexpected");
      else router.refresh();
    });
  return { pending, error, run };
}

export function ArchiveButton({ athleteId, archived }: { athleteId: string; archived: boolean }) {
  const t = useTranslations();
  const { pending, error, run } = useAction();
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant={archived ? "secondary" : "danger"}
        size="sm"
        disabled={pending}
        onClick={() => {
          if (!archived && !window.confirm(t("athletes.archiveConfirm"))) return;
          run(() => setAthleteArchived(athleteId, !archived));
        }}
      >
        {archived ? t("athletes.unarchive") : t("athletes.archive")}
      </Button>
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
    </div>
  );
}

export function EndAssignmentButton({ assignmentId }: { assignmentId: string }) {
  const t = useTranslations();
  const { pending, error, run } = useAction();
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(t("athletes.removeConfirm"))) return;
          run(() => endAssignment(assignmentId));
        }}
      >
        {t("athletes.removeFromRoster")}
      </Button>
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
    </>
  );
}

/** Athlete page: put this athlete on another team season roster (keeps current ones). */
export function AssignToTeam({ athleteId, teams }: { athleteId: string; teams: { id: string; label: string }[] }) {
  const t = useTranslations();
  const { pending, error, run } = useAction();
  const [teamId, setTeamId] = useState(teams[0]?.id ?? "");
  const [role, setRole] = useState<(typeof ROSTER_ROLES)[number]>("regular");
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select aria-label={t("athletes.team")} value={teamId} onChange={(e) => setTeamId(e.target.value)}>
          {teams.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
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
        <Button disabled={!teamId || pending} onClick={() => run(() => addExistingToRoster(athleteId, role, teamId))}>
          {t("athletes.assign")}
        </Button>
      </div>
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
    </div>
  );
}
