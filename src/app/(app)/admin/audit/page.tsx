import { getFormatter, getTranslations } from "next-intl/server";
import { Card, Table, Td, Th } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { getAuditLog, getMembers } from "@/features/admin/server/queries";

export async function generateMetadata() {
  return { title: (await getTranslations())("admin.audit") };
}

export default async function AdminAuditPage() {
  const [t, format, ctx] = await Promise.all([getTranslations(), getFormatter(), getUserContext()]);
  const org = ctx.organizations.find((o) => o.isAdmin);
  // The admin layout shows "no access"; pages render in parallel, so guard here too.
  if (!org) return null;
  const [log, members] = await Promise.all([getAuditLog(org.id), getMembers(org.id)]);
  const names = new Map(members.map((m) => [m.user_id, m.user?.full_name ?? ""]));

  return (
    <Card>
      <Table>
        <thead>
          <tr>
            <Th>{t("admin.when")}</Th>
            <Th>{t("admin.who")}</Th>
            <Th>{t("admin.table")}</Th>
            <Th>{t("admin.action")}</Th>
            <Th>{t("admin.changedFields")}</Th>
          </tr>
        </thead>
        <tbody>
          {log.map((e) => (
            <tr key={e.id}>
              <Td className="tabular whitespace-nowrap">{format.dateTime(new Date(e.occurred_at), "dateTime")}</Td>
              <Td>{e.actor_id ? (names.get(e.actor_id) ?? e.actor_id.slice(0, 8)) : "system"}</Td>
              <Td className="font-mono text-xs">{e.table_name}</Td>
              <Td>{e.action}</Td>
              <Td className="text-xs">{e.changed_fields?.join(", ")}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Card>
  );
}
