import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/display";
import { Checkbox, Input, Select } from "@/components/ui/form-controls";
import { getUserContext } from "@/lib/auth/context";
import { getDrillCategories, getDrills } from "@/features/drills/server/queries";
import { FavoriteButton } from "@/features/drills/components/drill-buttons";

export async function generateMetadata() {
  return { title: (await getTranslations("drills"))("title") };
}

export default async function DrillsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; fav?: string }>;
}) {
  const [t, ctx, sp] = await Promise.all([getTranslations(), getUserContext(), searchParams]);
  const orgId = ctx.activeTeamSeason?.organizationId ?? ctx.organizations[0]?.id;
  if (!orgId) return <EmptyState title={t("dashboard.noTeam")} />;
  const category = sp.category && /^[0-9a-f-]{36}$/i.test(sp.category) ? sp.category : undefined;

  const [categories, drills] = await Promise.all([
    getDrillCategories(orgId),
    getDrills(orgId, ctx.userId, { q: sp.q?.slice(0, 80), category, favorites: sp.fav === "1" }),
  ]);
  const catName = new Map(categories.map((c) => [c.id, ctx.locale === "en" ? c.name_en : c.name_el]));
  const canCreate = ctx.teamSeasons.some((ts) => ts.canCoach || ts.roles.includes("analyst"));

  return (
    <>
      <PageHeader
        title={t("drills.title")}
        actions={
          canCreate ? (
            <ButtonLink href="/drills/new">
              <Plus aria-hidden /> {t("drills.new")}
            </ButtonLink>
          ) : null
        }
      />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center" role="search">
        <Input
          name="q"
          type="search"
          defaultValue={sp.q ?? ""}
          placeholder={t("drills.searchPlaceholder")}
          aria-label={t("common.search")}
          className="sm:max-w-xs"
        />
        <Select name="category" defaultValue={category ?? ""} aria-label={t("drills.categories")} className="sm:max-w-56">
          <option value="">{t("drills.allCategories")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {catName.get(c.id)}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox name="fav" value="1" defaultChecked={sp.fav === "1"} /> {t("drills.favoritesOnly")}
        </label>
        <Button type="submit" variant="secondary">
          {t("common.search")}
        </Button>
      </form>

      <p className="text-muted-foreground mb-3 text-xs">{t("drills.count", { count: drills.length })}</p>
      {drills.length === 0 ? (
        <EmptyState title={sp.q || category || sp.fav ? t("drills.noResults") : t("drills.empty")} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {drills.map((d) => (
            <li key={d.id} className="border-border hover:border-primary flex flex-col gap-2 rounded-md border p-3">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/drills/${d.id}`} className="font-medium hover:underline">
                  {d.name}
                </Link>
                <FavoriteButton drillId={d.id} isFavorite={d.isFavorite} />
              </div>
              {d.objective ? <p className="text-muted-foreground line-clamp-2 text-sm">{d.objective}</p> : null}
              <div className="mt-auto flex flex-wrap gap-1">
                {d.categoryIds.map((id) => (
                  <Badge key={id} tone="primary">
                    {catName.get(id)}
                  </Badge>
                ))}
                <Badge>{"★".repeat(d.difficulty)}</Badge>
                {d.duration_minutes ? <Badge>{t("drills.minutes", { count: d.duration_minutes })}</Badge> : null}
                {d.visibility === "private" ? <Badge tone="warning">{t("drills.private")}</Badge> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
