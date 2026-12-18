import { getTranslations } from "next-intl/server";
import { Badge, Card, CardTitle, Table, Td, Th } from "@/components/ui/display";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { getUserContext } from "@/lib/auth/context";
import { getMembers } from "@/features/admin/server/queries";
import { ActionForm } from "@/features/admin/components/action-form";
import { inviteMember } from "@/features/admin/server/actions";

export async function generateMetadata() {
  return { title: (await getTranslations())("admin.members") };
}

export default async function AdminPeoplePage() {
  const [t, ctx] = await Promise.all([getTranslations(), getUserContext()]);
  const org = ctx.organizations.find((o) => o.isAdmin);
  // The admin layout shows "no access"; pages render in parallel, so guard here too.
  if (!org) return null;
  const members = await getMembers(org.id);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardTitle>{t("admin.members")}</CardTitle>
        <Table>
          <thead>
            <tr>
              <Th>{t("admin.fullName")}</Th>
              <Th>{t("admin.role")}</Th>
              <Th>{t("common.status")}</Th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <Td>{m.user?.full_name}</Td>
                <Td>
                  <Badge tone={m.role === "club_admin" ? "primary" : "neutral"}>
                    {m.role === "club_admin" ? t("admin.clubAdmin") : t("admin.member")}
                  </Badge>
                </Td>
                <Td>{m.status}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card>
        <CardTitle>{t("admin.invite")}</CardTitle>
        <p className="text-muted-foreground mb-3 text-xs">{t("admin.inviteHelp")}</p>
        <ActionForm action={inviteMember} submitLabel={t("admin.invite")} className="grid gap-3 sm:grid-cols-3">
          <Field label={t("auth.email")} htmlFor="inv-email">
            <Input id="inv-email" name="email" type="email" required />
          </Field>
          <Field label={t("admin.fullName")} htmlFor="inv-name">
            <Input id="inv-name" name="full_name" required maxLength={200} />
          </Field>
          <Field label={t("admin.role")} htmlFor="inv-role">
            <Select id="inv-role" name="role" defaultValue="member">
              <option value="member">{t("admin.member")}</option>
              <option value="club_admin">{t("admin.clubAdmin")}</option>
            </Select>
          </Field>
        </ActionForm>
      </Card>
    </div>
  );
}
