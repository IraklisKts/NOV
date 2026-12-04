import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, CardTitle, Table, Td, Th } from "@/components/ui/display";
import { formatValue, mean } from "../domain/values";
import {
  CSS_DISTANCES,
  CSS_ZONES,
  RSA_CODES,
  aerobicGroup,
  computeCss,
  computeRsa,
  decrementBand,
  paceAt,
  speedGroup,
} from "../domain/endurance";

type Test = { id: string; code: string };
type Athlete = { id: string; name: string; cap: number | null };

const BAND_TONE = { good: "success", fair: "warning", poor: "danger" } as const;

/** CSS paces and RSA metrics of a testing day, derived from the raw times. */
export async function EnduranceAnalysis({
  tests,
  athletes,
  results,
}: {
  tests: Test[];
  athletes: Athlete[];
  /** `${athleteId}:${testId}` → value */
  results: Record<string, number>;
}) {
  const cssTests = tests.filter((x) => CSS_DISTANCES[x.code]);
  const rsaTests = RSA_CODES.map((c) => tests.find((x) => x.code === c)).filter((x): x is Test => Boolean(x));
  const hasCss = cssTests.length >= 2;
  const hasRsa = rsaTests.length >= 2;
  if (!hasCss && !hasRsa) return null;

  const [t, locale] = await Promise.all([getTranslations("ergo.endurance"), getLocale()]);
  const sec = (v: number | null | undefined) => formatValue(v, "s", 1, locale);
  const num = (v: number | null | undefined, d: number) => formatValue(v, "points", d, locale);

  const rows = athletes
    .map((a) => {
      const css = hasCss
        ? computeCss(cssTests.map((x) => ({ distance: CSS_DISTANCES[x.code], seconds: results[`${a.id}:${x.id}`] ?? 0 })))
        : null;
      const rsa = hasRsa ? computeRsa(rsaTests.map((x) => results[`${a.id}:${x.id}`])) : null;
      return { ...a, css, rsa };
    })
    .filter((r) => r.css || r.rsa);
  if (rows.length === 0) return null;

  const teamCss = mean(rows.flatMap((r) => (r.css ? [r.css.css] : [])));
  const teamBest = mean(rows.flatMap((r) => (r.rsa ? [r.rsa.best] : [])));
  const teamDec = mean(rows.flatMap((r) => (r.rsa ? [r.rsa.decrement] : [])));

  return (
    <Card data-testid="endurance-analysis">
      <CardTitle>{t("title")}</CardTitle>
      <p className="text-muted-foreground mb-3 text-xs">{t("help")}</p>
      <Table>
        <thead>
          <tr>
            <Th>{t("athlete")}</Th>
            {hasCss ? (
              <>
                <Th className="text-right">{t("css")}</Th>
                <Th className="text-right">{t("pace100")}</Th>
                <Th className="text-right">{t("pace80")}</Th>
                <Th className="text-right">{t("pace40")}</Th>
                <Th>{t("aerobicGroup")}</Th>
              </>
            ) : null}
            {hasRsa ? (
              <>
                <Th className="text-right">{t("best20")}</Th>
                <Th className="text-right">{t("mean20")}</Th>
                <Th className="text-right">{t("fatigue")}</Th>
                <Th className="text-right">{t("decrement")}</Th>
                <Th>{t("speedGroup")}</Th>
              </>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td>
                {r.cap != null ? <span className="text-muted-foreground tabular mr-1">{r.cap}</span> : null}
                {r.name}
              </Td>
              {hasCss ? (
                r.css ? (
                  <>
                    <Td className="tabular text-right font-semibold">{num(r.css.css, 3)}</Td>
                    <Td className="tabular text-right">{sec(paceAt(r.css.css, 100))}</Td>
                    <Td className="tabular text-right">{sec(paceAt(r.css.css, 80))}</Td>
                    <Td className="tabular text-right">{sec(paceAt(r.css.css, 40))}</Td>
                    <Td>
                      <Badge tone="info">{t(`group.${aerobicGroup(paceAt(r.css.css, 40))}`)}</Badge>
                    </Td>
                  </>
                ) : (
                  <Td colSpan={5} className="text-muted-foreground text-xs">
                    {t("cssMissing")}
                  </Td>
                )
              ) : null}
              {hasRsa ? (
                r.rsa ? (
                  <>
                    <Td className="tabular text-right font-semibold">{num(r.rsa.best, 2)}</Td>
                    <Td className="tabular text-right">{num(r.rsa.mean, 2)}</Td>
                    <Td className="tabular text-right">{num(r.rsa.fatigue, 1)}%</Td>
                    <Td className="text-right">
                      <Badge tone={BAND_TONE[decrementBand(r.rsa.decrement)]} className="tabular">
                        {num(r.rsa.decrement, 1)}%
                      </Badge>
                    </Td>
                    <Td>
                      <Badge tone="neutral">{t(`group.${speedGroup(r.rsa.best)}`)}</Badge>
                    </Td>
                  </>
                ) : (
                  <Td colSpan={5} className="text-muted-foreground text-xs">
                    {t("rsaMissing")}
                  </Td>
                )
              ) : null}
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="text-muted-foreground mt-2 text-xs">
        {[
          teamCss != null ? `${t("teamCss")} ${num(teamCss, 3)} m/s · ${t("pace100")} ${sec(paceAt(teamCss, 100))}` : null,
          teamBest != null ? `${t("teamBest20")} ${num(teamBest, 2)}″` : null,
          teamDec != null ? `${t("teamDecrement")} ${num(teamDec, 1)}%` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {hasCss ? (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-medium">{t("zones")}</summary>
          <p className="text-muted-foreground my-2 text-xs">{t("zonesHelp")}</p>
          <Table>
            <thead>
              <tr>
                <Th>{t("athlete")}</Th>
                {CSS_ZONES.map((z) => (
                  <Th key={z} className="text-right">
                    {Math.round(z * 100)}%
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((r) => r.css)
                .map((r) => (
                  <tr key={r.id}>
                    <Td>{r.name}</Td>
                    {CSS_ZONES.map((z) => (
                      <Td key={z} className="tabular text-right">
                        {sec(paceAt(r.css!.css, 100, z))}
                      </Td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </Table>
        </details>
      ) : null}
    </Card>
  );
}
