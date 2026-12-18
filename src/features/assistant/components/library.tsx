"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardTitle } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import type { Author } from "../domain/literature";
import { formatApa } from "../domain/references";
import { addNote, addSourceByDoi, deleteNote, deleteSource } from "../server/actions";

type Source = {
  id: string;
  title: string;
  authors: unknown;
  year: number | null;
  journal: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  doi: string | null;
  url: string | null;
  note: string | null;
  tags: string[];
  visibility: string;
  created_by: string;
};
type Note = { id: string; title: string; body: string; tags: string[]; visibility: string; author_id: string };

export function Library({ sources, notes, userId }: { sources: Source[]; notes: Note[]; userId: string }) {
  const t = useTranslations("assistant.library");
  const tErr = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [doi, setDoi] = useState("");
  const [note, setNote] = useState("");
  const [tags, setTags] = useState("");
  const [nTitle, setNTitle] = useState("");
  const [nBody, setNBody] = useState("");
  const [nTags, setNTags] = useState("");
  const [nVis, setNVis] = useState<"organization" | "private">("organization");

  const showError = (key: string, fields?: Record<string, string[]>) => {
    const f = fields ? Object.values(fields)[0]?.[0] : undefined;
    setFieldError(f && t.has(`fieldError.${f}`) ? t(`fieldError.${f}` as "fieldError.invalidDoi") : null);
    setError(t.has(`error.${key}`) ? t(`error.${key}` as "error.registryUnavailable") : tErr(key as "unexpected"));
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardTitle>{t("addSource")}</CardTitle>
        <p className="text-muted-foreground mb-3 text-xs">{t("addSourceHint")}</p>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              setFieldError(null);
              const r = await addSourceByDoi({ doi, note, tags });
              if (!r.ok) return showError(r.error, r.fieldErrors);
              setDoi("");
              setNote("");
              setTags("");
              router.refresh();
            });
          }}
        >
          <Field label={t("doi")} htmlFor="kb-doi" error={fieldError ?? undefined}>
            <Input id="kb-doi" value={doi} onChange={(e) => setDoi(e.target.value)} placeholder="10.xxxx/…" required />
          </Field>
          <Field label={t("note")} htmlFor="kb-note">
            <Textarea id="kb-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={5000} rows={2} />
          </Field>
          <Field label={t("tags")} htmlFor="kb-tags">
            <Input id="kb-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t("tagsPlaceholder")} />
          </Field>
          <div>
            <Button type="submit" disabled={pending || !doi.trim()}>
              {pending ? t("verifying") : t("addSourceButton")}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <CardTitle>{t("addNote")}</CardTitle>
        <p className="text-muted-foreground mb-3 text-xs">{t("addNoteHint")}</p>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const r = await addNote({ title: nTitle, body: nBody, tags: nTags, visibility: nVis });
              if (!r.ok) return showError(r.error);
              setNTitle("");
              setNBody("");
              setNTags("");
              router.refresh();
            });
          }}
        >
          <Field label={t("noteTitle")} htmlFor="kb-ntitle">
            <Input id="kb-ntitle" value={nTitle} onChange={(e) => setNTitle(e.target.value)} maxLength={200} required />
          </Field>
          <Field label={t("noteBody")} htmlFor="kb-nbody">
            <Textarea
              id="kb-nbody"
              value={nBody}
              onChange={(e) => setNBody(e.target.value)}
              maxLength={20000}
              rows={4}
              required
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("tags")} htmlFor="kb-ntags">
              <Input id="kb-ntags" value={nTags} onChange={(e) => setNTags(e.target.value)} placeholder={t("tagsPlaceholder")} />
            </Field>
            <Field label={t("visibility")} htmlFor="kb-nvis">
              <Select id="kb-nvis" value={nVis} onChange={(e) => setNVis(e.target.value as "organization" | "private")}>
                <option value="organization">{t("visibilityOrganization")}</option>
                <option value="private">{t("visibilityPrivate")}</option>
              </Select>
            </Field>
          </div>
          <div>
            <Button type="submit" disabled={pending || !nTitle.trim() || !nBody.trim()}>
              {t("addNoteButton")}
            </Button>
          </div>
        </form>
      </Card>

      {error ? (
        <div className="lg:col-span-2">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <Card className="lg:col-span-2">
        <CardTitle>{t("sources", { count: sources.length })}</CardTitle>
        {sources.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("noSources")}</p>
        ) : (
          <ul className="divide-border flex flex-col divide-y">
            {sources.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0 text-sm">
                  <p>{formatApa({ ...s, authors: (Array.isArray(s.authors) ? s.authors : []) as Author[] })}</p>
                  {s.note ? <p className="text-muted-foreground mt-1 text-xs">{s.note}</p> : null}
                  {s.tags.length ? (
                    <p className="mt-1 flex flex-wrap gap-1">
                      {s.tags.map((x) => (
                        <Badge key={x}>{x}</Badge>
                      ))}
                    </p>
                  ) : null}
                </div>
                {s.created_by === userId ? (
                  <DeleteButton
                    label={t("delete")}
                    confirm={t("deleteSourceConfirm")}
                    onDelete={() =>
                      start(async () => {
                        const r = await deleteSource(s.id);
                        if (!r.ok) showError(r.error);
                        router.refresh();
                      })
                    }
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="lg:col-span-2">
        <CardTitle>{t("notes", { count: notes.length })}</CardTitle>
        {notes.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("noNotes")}</p>
        ) : (
          <ul className="divide-border flex flex-col divide-y">
            {notes.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0 text-sm">
                  <p className="flex items-center gap-1.5 font-medium">
                    {n.visibility === "private" ? (
                      <Lock className="text-muted-foreground size-3.5" aria-label={t("visibilityPrivate")} />
                    ) : null}
                    {n.title}
                  </p>
                  <p className="text-muted-foreground mt-0.5 line-clamp-3 text-xs whitespace-pre-line">{n.body}</p>
                </div>
                {n.author_id === userId ? (
                  <DeleteButton
                    label={t("delete")}
                    confirm={t("deleteNoteConfirm")}
                    onDelete={() =>
                      start(async () => {
                        const r = await deleteNote(n.id);
                        if (!r.ok) showError(r.error);
                        router.refresh();
                      })
                    }
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function DeleteButton({ label, confirm, onDelete }: { label: string; confirm: string; onDelete: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={label}
      onClick={() => {
        if (window.confirm(confirm)) onDelete();
      }}
    >
      <Trash2 />
    </Button>
  );
}
