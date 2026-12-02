import { getTranslations } from "next-intl/server";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { athensToday } from "@/lib/dates";
import { getErgoTests } from "@/features/ergometrics/server/queries";
import { ErgoSessionForm } from "@/features/ergometrics/components/session-form";

export async function generateMetadata() {
  return { title: (await getTranslations("ergo"))("newSession") };
}

export default async function NewErgoSessionPage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const ts = ctx.activeTeamSeason;
  if (!ts?.canCoach) return <EmptyState title={t("errors.forbidden")} />;
  const tests = await getErgoTests(ts.organizationId);
  return (
    <>
      <PageHeader title={t("ergo.newSession")} description={`${ts.teamName} · ${ts.seasonName}`} />
      <ErgoSessionForm tests={tests} today={athensToday()} />
    </>
  );
}
