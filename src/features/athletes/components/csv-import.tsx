"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardTitle } from "@/components/ui/display";
import { parseAthleteRows, type ImportRow, type RowError } from "../domain/csv-import";
import { importAthletes } from "../server/actions";

export function CsvImport({ teamLabel }: { teamLabel: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<{ rows: ImportRow[]; errors: RowError[] } | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);

  const onFile = (file: File | undefined) => {
    setMessage(null);
    setParsed(null);
    if (!file) return;
    setFileName(file.name);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      complete: (res) => {
        if (res.data.length === 0) {
          setMessage({ tone: "warning", text: t("import.emptyFile") });
          return;
        }
        setParsed(parseAthleteRows(res.data.slice(0, 500)));
      },
      error: () => setMessage({ tone: "danger", text: t("errors.invalid") }),
    });
  };

  const run = () =>
    start(async () => {
      if (!parsed?.rows.length) return;
      const r = await importAthletes(parsed.rows, fileName);
      if (!r.ok) {
        setMessage({ tone: "danger", text: t(`errors.${r.error}` as "errors.unexpected") });
        return;
      }
      setMessage({ tone: "success", text: t("import.result", r.data) });
      setParsed(null);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <p className="text-muted-foreground mb-3 text-sm">{t("import.help")}</p>
        <p className="text-muted-foreground mb-4 text-xs">
          {t("athletes.minimisationNote")} {t("import.duplicateNote")}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="border-border bg-surface hover:bg-border/60 inline-flex h-10 cursor-pointer items-center rounded-md border px-4 text-sm font-medium">
            {t("import.chooseFile")}
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          {fileName ? <span className="text-sm">{fileName}</span> : null}
          <Link href="/athletes/import/template" prefetch={false} className="text-primary text-sm hover:underline">
            {t("import.template")}
          </Link>
        </div>
      </Card>

      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

      {parsed ? (
        <Card>
          <CardTitle>{t("import.preview", { valid: parsed.rows.length, invalid: parsed.errors.length })}</CardTitle>
          {parsed.errors.length > 0 ? (
            <Alert tone="warning" title={t("import.errorsTitle")}>
              <ul className="list-disc pl-5">
                {parsed.errors.slice(0, 50).map((e) => (
                  <li key={e.line}>
                    {t("import.line", {
                      line: e.line,
                      fields: e.errors.map((f) => t(`import.field.${f}` as "import.field.position")).join(", "),
                    })}
                  </li>
                ))}
              </ul>
            </Alert>
          ) : null}
          {parsed.rows.length > 0 ? (
            <>
              <ul className="my-4 grid gap-1 text-sm sm:grid-cols-2">
                {parsed.rows.slice(0, 40).map((r, i) => (
                  <li key={i} className="tabular">
                    {r.cap_number ?? "–"} · {r.last_name} {r.first_name} · {r.date_of_birth} · {t(`positionsShort.${r.position}`)}
                  </li>
                ))}
              </ul>
              <Button onClick={run} disabled={pending}>
                {pending ? t("common.saving") : t("import.confirm", { count: parsed.rows.length, team: teamLabel })}
              </Button>
            </>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
