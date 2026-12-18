import { describe, expect, it } from "vitest";
import { normalizeDoi, parseCrossrefWork, parseEuropePmc, stripTags, titleSimilarity, verify } from "./literature";
import { formatApa, formatVancouver, shortCite } from "./references";
import { extractCitations, splitCitations } from "./citations";
import { redactNames } from "./redact";

// Synthetic registry payloads (shape of Europe PMC / Crossref responses; not real papers)
const epmc = {
  resultList: {
    result: [
      {
        title: "Sleep and <i>repeated sprint</i> ability in adolescent female players.",
        authorList: {
          author: [
            { lastName: "Doe", firstName: "Jane A" },
            { lastName: "Roe", initials: "R" },
          ],
        },
        journalInfo: { yearOfPublication: 2024, volume: "12", issue: "3", journal: { title: "Journal of Synthetic Sport" } },
        pageInfo: "100-110",
        doi: "10.9999/JSS.2024.001",
        pmid: "12345",
        abstractText: "<h4>Purpose</h4>To test &amp; measure.",
        isOpenAccess: "Y",
        pubTypeList: { pubType: ["Journal Article"] },
      },
      { title: "" },
    ],
  },
};
const crossref = {
  DOI: "10.9999/jss.2024.001",
  title: ["Sleep and repeated sprint ability in adolescent female players"],
  author: [
    { family: "Doe", given: "Jane A." },
    { family: "Roe", given: "Richard" },
  ],
  "container-title": ["Journal of Synthetic Sport"],
  issued: { "date-parts": [[2024, 5]] },
  volume: "12",
  issue: "3",
  page: "100-110",
  type: "journal-article",
};

describe("literature parsing", () => {
  it("normalises DOIs and rejects non-DOIs", () => {
    expect(normalizeDoi("https://doi.org/10.1000/ABC.1")).toBe("10.1000/abc.1");
    expect(normalizeDoi("doi: 10.1000/x")).toBe("10.1000/x");
    expect(normalizeDoi("not a doi")).toBeNull();
  });

  it("strips registry markup", () => {
    expect(stripTags("<h4>Aim</h4> A &amp; B")).toBe("Aim A & B");
  });

  it("parses Europe PMC results and skips records without a title", () => {
    const [r, ...rest] = parseEuropePmc(epmc);
    expect(rest).toHaveLength(0);
    expect(r).toMatchObject({
      title: "Sleep and repeated sprint ability in adolescent female players",
      year: 2024,
      doi: "10.9999/jss.2024.001",
      isOpenAccess: true,
      abstract: "Purpose To test & measure.",
    });
    expect(r!.authors).toEqual([
      { family: "Doe", given: "Jane A" },
      { family: "Roe", given: "R" },
    ]);
  });

  it("verifies a hit against Crossref and keeps the registry metadata", () => {
    const hit = parseEuropePmc(epmc)[0]!;
    const v = verify(hit, parseCrossrefWork(crossref));
    expect(v.verified).toBe(true);
    expect(v.authors[1]).toEqual({ family: "Roe", given: "Richard" });
    expect(v.pmid).toBe("12345");
    expect(v.abstract).toContain("measure");
  });

  it("does not verify a DOI whose registry title is a different paper", () => {
    const hit = parseEuropePmc(epmc)[0]!;
    const other = parseCrossrefWork({ ...crossref, title: ["Ball velocity in elite male shooters"] });
    expect(verify(hit, other)).toMatchObject({ verified: false, issue_: "title_mismatch" });
    expect(verify(hit, null)).toMatchObject({ verified: false, issue_: "doi_not_found" });
    expect(verify({ ...hit, doi: null }, null)).toMatchObject({ verified: false, issue_: "no_doi" });
    expect(verify(hit, "unavailable")).toMatchObject({ verified: false, issue_: "registry_unavailable" });
  });

  it("measures title similarity ignoring case, accents and punctuation", () => {
    expect(titleSimilarity("Ύπνος και απόδοση!", "υπνος και αποδοση")).toBe(1);
    expect(titleSimilarity("abc def ghi", "xyz uvw")).toBe(0);
  });
});

describe("reference formatting", () => {
  const ref = parseCrossrefWork(crossref)!;
  it("formats APA 7", () => {
    expect(formatApa(ref)).toBe(
      "Doe, J. A., & Roe, R. (2024). Sleep and repeated sprint ability in adolescent female players. Journal of Synthetic Sport, 12(3), 100-110. https://doi.org/10.9999/jss.2024.001",
    );
  });
  it("formats Vancouver", () => {
    expect(formatVancouver(ref)).toBe(
      "Doe JA, Roe R. Sleep and repeated sprint ability in adolescent female players. Journal of Synthetic Sport. 2024;12(3):100-110. doi:10.9999/jss.2024.001",
    );
  });
  it("makes short inline citations", () => {
    expect(shortCite(ref)).toBe("Doe & Roe, 2024");
    expect(
      shortCite({
        authors: [
          { family: "A", given: null },
          { family: "B", given: null },
          { family: "C", given: null },
        ],
        year: null,
      }),
    ).toBe("A et al., n.d.");
  });
});

describe("citation markers", () => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  it("extracts DOI, library and note markers once each", () => {
    const text = `Sleep matters [doi:10.9999/JSS.2024.001]. Also [kb:${id}] and [note:${id}] and again [doi:10.9999/jss.2024.001].`;
    expect(extractCitations(text).map((c) => `${c.kind}:${c.key}`)).toEqual([
      "doi:10.9999/jss.2024.001",
      `kb:${id}`,
      `note:${id}`,
    ]);
  });
  it("splits text around markers for rendering", () => {
    const parts = splitCitations("A [doi:10.1000/x] B");
    expect(parts).toEqual([{ text: "A " }, { cite: { kind: "doi", key: "10.1000/x", raw: "[doi:10.1000/x]" } }, { text: " B" }]);
  });
});

describe("name redaction", () => {
  const roster = [
    { first: "Ελένη", last: "Π." },
    { first: "Μαρία", last: "Κ." },
    { first: "Ιω", last: "Σ." },
  ];
  it("replaces first names and first + initial, ignoring accents and case", () => {
    const r = redactNames("Η ελενη π. και η ΜΑΡΙΑ κουράστηκαν, η Μαριάννα όχι.", roster, "[αθλήτρια]");
    expect(r.text).toBe("Η [αθλήτρια] και η [αθλήτρια] κουράστηκαν, η Μαριάννα όχι.");
    expect(r.count).toBe(2);
  });
  it("leaves short names alone unless the surname initial follows", () => {
    expect(redactNames("Ιω Σ. ήρθε", roster, "X").text).toBe("X ήρθε");
    expect(redactNames("ιωδιο", roster, "X").count).toBe(0);
  });
});
