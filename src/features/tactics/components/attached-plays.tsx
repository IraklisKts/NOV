"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/display";
import { Select } from "@/components/ui/form-controls";
import type { FrameData } from "../domain/frame";
import { attachPlay, detachPlay } from "../server/actions";
import { TacticPreview } from "./tactic-preview";

type Linked = {
  linkId: string;
  tacticId: string;
  name: string;
  situation: string;
  length: number;
  frames: { duration_ms: number; data: FrameData }[];
};

/** Plays attached to a match plan version or a training session, with animated previews. */
export function AttachedPlays({
  target,
  linked,
  options,
  canEdit,
}: {
  target: { kind: "plan" | "session"; id: string };
  linked: Linked[];
  options: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [choice, setChoice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const available = options.filter((o) => !linked.some((l) => l.tacticId === o.id));

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "unexpected");
      else {
        setChoice("");
        router.refresh();
      }
    });

  return (
    <div className="flex flex-col gap-3">
      {linked.length === 0 ? <p className="text-muted-foreground text-sm">{t("attachedPlays.empty")}</p> : null}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {linked.map((l) => (
          <li key={l.linkId} className="border-border flex flex-col gap-2 rounded-md border p-2">
            <Link href={`/tactics/${l.tacticId}`} aria-label={l.name}>
              <TacticPreview frames={l.frames} length={l.length} label={l.name} />
            </Link>
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link href={`/tactics/${l.tacticId}`} className="text-sm font-medium hover:underline">
                  {l.name}
                </Link>
                <div className="mt-1">
                  <Badge tone="primary">{t(`tactics.situations.${l.situation as "other"}`)}</Badge>
                </div>
              </div>
              {canEdit ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${t("attachedPlays.detach")} — ${l.name}`}
                  disabled={pending}
                  onClick={() => run(() => detachPlay(l.linkId))}
                >
                  <X />
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {canEdit && available.length > 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select
            aria-label={t("attachedPlays.choose")}
            value={choice}
            onChange={(e) => setChoice(e.target.value)}
            className="sm:max-w-sm"
          >
            <option value="">{t("attachedPlays.choose")}…</option>
            {available.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
          <Button variant="secondary" disabled={!choice || pending} onClick={() => run(() => attachPlay(target, choice))}>
            {t("attachedPlays.attach")}
          </Button>
        </div>
      ) : null}
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
    </div>
  );
}
