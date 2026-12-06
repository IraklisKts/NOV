"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/display";
import { Checkbox, Input, Select } from "@/components/ui/form-controls";
import { createGroup, deleteGroup, setGroupMembers } from "../server/actions";

type Athlete = { id: string; name: string; goalkeeper: boolean };
type Group = { id: string; kind: "level" | "swim"; name: string; notes: string | null; members: string[] };

export function GroupsEditor({ groups, athletes, canEdit }: { groups: Group[]; athletes: Athlete[]; canEdit: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const nameOf = (id: string) => athletes.find((a) => a.id === id)?.name ?? "—";

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "unexpected");
      else after?.();
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      {(["level", "swim"] as const).map((kind) => {
        const list = groups.filter((g) => g.kind === kind);
        const assigned = new Set(list.flatMap((g) => g.members));
        const unassigned = athletes.filter((a) => !assigned.has(a.id));
        return (
          <div key={kind}>
            <h3 className="mb-2 text-sm font-semibold">{t(`periodization.groupKind.${kind}`)}</h3>
            {list.length === 0 ? <p className="text-muted-foreground text-sm">{t("periodization.noGroups")}</p> : null}
            <ul className="flex flex-col gap-2">
              {list.map((g) => (
                <li key={g.id} className="border-border rounded-md border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {g.name} <span className="text-muted-foreground text-xs">({g.members.length})</span>
                    </span>
                    {canEdit ? (
                      <span className="flex gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(editing === g.id ? null : g.id);
                            setSelected(new Set(g.members));
                          }}
                        >
                          <Users />
                          {t("periodization.editMembers")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={`${t("periodization.deleteGroup")}: ${g.name}`}
                          disabled={pending}
                          onClick={() => {
                            if (window.confirm(`${t("periodization.confirmDelete")} ${g.name}`)) run(() => deleteGroup(g.id));
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </span>
                    ) : null}
                  </div>
                  {editing === g.id ? (
                    <div className="mt-3">
                      <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                        {athletes.map((a) => (
                          <label key={a.id} className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={selected.has(a.id)}
                              onChange={(e) => {
                                const next = new Set(selected);
                                if (e.target.checked) next.add(a.id);
                                else next.delete(a.id);
                                setSelected(next);
                              }}
                            />
                            {a.name}
                            {a.goalkeeper ? <Badge>GK</Badge> : null}
                          </label>
                        ))}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            run(
                              () => setGroupMembers(g.id, [...selected]),
                              () => setEditing(null),
                            )
                          }
                        >
                          {t("periodization.save")}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setEditing(null)}>
                          {t("periodization.cancel")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {g.members.length ? g.members.map(nameOf).join(", ") : t("periodization.noMembers")}
                    </p>
                  )}
                  {g.notes ? <p className="mt-1 text-xs italic">{g.notes}</p> : null}
                </li>
              ))}
            </ul>
            {list.length > 0 && unassigned.length > 0 ? (
              <p className="text-muted-foreground mt-2 text-xs">
                {t("periodization.noGroupMembers")}: {unassigned.map((a) => a.name).join(", ")}
              </p>
            ) : null}
          </div>
        );
      })}

      {canEdit ? (
        <form
          className="flex flex-wrap items-end gap-2"
          action={(fd) =>
            run(
              () =>
                createGroup({
                  kind: String(fd.get("kind")) as "level",
                  name: String(fd.get("name") ?? ""),
                }),
              () => (document.getElementById("group-name") as HTMLInputElement | null)?.form?.reset(),
            )
          }
        >
          <Select name="kind" aria-label={t("periodization.kind")} className="w-auto">
            <option value="level">{t("periodization.groupKind.level")}</option>
            <option value="swim">{t("periodization.groupKind.swim")}</option>
          </Select>
          <Input
            id="group-name"
            name="name"
            required
            maxLength={60}
            placeholder={t("periodization.groupName")}
            className="w-48"
          />
          <Button type="submit" variant="secondary" disabled={pending}>
            {t("periodization.newGroup")}
          </Button>
        </form>
      ) : null}
      {error ? <Alert tone="danger">{t(`errors.${error}` as "errors.unexpected")}</Alert> : null}
    </div>
  );
}
