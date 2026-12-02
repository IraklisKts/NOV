"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Copy, Lock, Printer } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { createMatchPlanVersion } from "../server/actions";

/** Plan versions of a match: switch, create a copy, open the printable sheet. */
export function VersionBar({
  matchId,
  versions,
  selectedId,
  canEdit,
}: {
  matchId: string;
  versions: { id: string; version_no: number; name: string | null; status: "draft" | "final" }[];
  selectedId: string | null;
  canEdit: boolean;
}) {
  const t = useTranslations("prep");
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted-foreground text-sm">{t("versions")}:</span>
      <ol className="flex flex-wrap gap-1">
        {versions.map((v) => (
          <li key={v.id}>
            <Link
              href={`/matches/${matchId}/prepare?plan=${v.id}`}
              aria-current={v.id === selectedId ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center gap-1 rounded-md border px-3 text-sm",
                v.id === selectedId ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-surface",
              )}
            >
              {v.status === "final" ? <Lock className="size-3" aria-label={t("final")} /> : null}
              {v.name ? v.name : t("version", { n: v.version_no })}
            </Link>
          </li>
        ))}
      </ol>
      {canEdit ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await createMatchPlanVersion(matchId, selectedId);
              if (r.ok) router.push(`/matches/${matchId}/prepare?plan=${r.data.planId}`);
            })
          }
        >
          <Copy aria-hidden /> {selectedId ? t("newVersion") : t("newEmptyVersion")}
        </Button>
      ) : null}
      {selectedId ? (
        <ButtonLink href={`/matches/${matchId}/sheet?plan=${selectedId}`} variant="ghost" size="sm" prefetch={false}>
          <Printer aria-hidden /> {t("printSheet")}
        </ButtonLink>
      ) : null}
    </div>
  );
}
