import { getFormatter, getTranslations } from "next-intl/server";
import { Pin } from "lucide-react";
import { Badge, EmptyState } from "@/components/ui/display";
import type { getAnnouncements } from "../server/queries";
import { DeleteAnnouncementButton } from "./announcement-form";

type Item = Awaited<ReturnType<typeof getAnnouncements>>[number];

function isExpired(expiresAt: string | null, now = Date.now()) {
  return expiresAt != null && new Date(expiresAt).getTime() <= now;
}

export async function AnnouncementList({
  items,
  userId,
  isAdmin,
  compact = false,
}: {
  items: Item[];
  userId: string;
  isAdmin: boolean;
  compact?: boolean;
}) {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  if (items.length === 0)
    return compact ? (
      <p className="text-muted-foreground text-sm">{t("announcements.empty")}</p>
    ) : (
      <EmptyState title={t("announcements.empty")} />
    );
  return (
    <ul className="flex flex-col gap-3">
      {items.map((a) => {
        const expired = isExpired(a.expires_at);
        const targets = (a.targets ?? []).map((x) => `${x.team_season?.team?.name} · ${x.team_season?.season?.name}`);
        return (
          <li key={a.id} className="border-border rounded-md border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="flex items-center gap-2 font-medium">
                {a.pinned ? <Pin className="text-primary size-4" aria-label={t("announcements.pinnedBadge")} /> : null}
                {a.title}
              </p>
              <div className="flex flex-wrap items-center gap-1">
                {expired ? <Badge>{t("announcements.expiredBadge")}</Badge> : null}
                {targets.length === 0 ? (
                  <Badge tone="primary">{t("announcements.wholeClub")}</Badge>
                ) : (
                  targets.map((label) => (
                    <Badge key={label} tone="info">
                      {label}
                    </Badge>
                  ))
                )}
              </div>
            </div>
            <p className={compact ? "mt-1 line-clamp-3 text-sm whitespace-pre-line" : "mt-2 text-sm whitespace-pre-line"}>
              {a.body}
            </p>
            <div className="text-muted-foreground mt-2 flex items-center justify-between text-xs">
              <span>
                {t("announcements.by", {
                  name: a.author?.full_name ?? "",
                  date: format.dateTime(new Date(a.published_at), "dateTime"),
                })}
              </span>
              {!compact && (a.author_id === userId || isAdmin) ? <DeleteAnnouncementButton id={a.id} /> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
