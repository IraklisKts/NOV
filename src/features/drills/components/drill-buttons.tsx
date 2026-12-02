"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { archiveDrill, toggleFavorite } from "../server/actions";

export function FavoriteButton({ drillId, isFavorite }: { drillId: string; isFavorite: boolean }) {
  const t = useTranslations("drills");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={isFavorite}
      aria-label={isFavorite ? t("unfavorite") : t("favorite")}
      title={isFavorite ? t("unfavorite") : t("favorite")}
      onClick={() =>
        start(async () => {
          await toggleFavorite(drillId, !isFavorite);
          router.refresh();
        })
      }
      className="hover:bg-surface rounded p-2"
    >
      <Star className={cn("size-5", isFavorite ? "fill-warning text-warning" : "text-muted-foreground")} />
    </button>
  );
}

export function ArchiveDrillButton({ drillId }: { drillId: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await archiveDrill(drillId);
          if (r.ok) router.push("/drills");
        })
      }
    >
      {t("drills.archive")}
    </Button>
  );
}
