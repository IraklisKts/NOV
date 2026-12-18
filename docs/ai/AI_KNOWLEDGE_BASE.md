# NOV AI Sports Science Assistant: knowledge base

**Status:** Draft proposal for review, 2026-12-18.

## 1. Purpose and principles

One scientific knowledge infrastructure shared by every working context (brief §7).

- **Traceable:** every piece of knowledge the agent uses is attached to a source. That source is a verified publication, a document a user uploaded, or a coaching note with an author.
- **Typed by evidence:** what kind of source it is, its population and its design are stored as metadata, so the agent can tell an adolescent female sample from an adult elite male one.
- **Knowledge, not personal data:** the knowledge base holds no athlete records. Operational data and research datasets stay in their own tables with their own access rules. *Knowledge sharing does not mean data sharing.*
- **Licence-aware:** full text is stored only when the licence or the uploader's rights allow it. Otherwise only metadata, the abstract and the user's notes are stored.

## 2. Content tiers

| Tier | Examples | Who adds it | Visible to |
|---|---|---|---|
| **Scientific literature** | Papers on water polo, swimming, female and adolescent athletes, sleep, load monitoring, physiology, biomechanics | Imported via literature search or upload | All assistant users of the organisation (metadata, abstracts). Full text per licence |
| **Reference texts** | Position stands, consensus statements, federation rules (with licence) | Head coach / product owner | Organisation |
| **Club methodology** | Training zones Z1–Z5 (existing `training_zones` reference text), periodisation rules, swim-set preferences (20 m widths, ≤ 200 m), drill library | Already in the app, or written by the head coach | Organisation |
| **Coaching knowledge** | Isidora's notes: principles, cues, tactical preferences, lessons learned | Head coach | Organisation or private (per note) |
| **PhD library** | The researcher's own collection, annotations, review tables | Researcher | Research project members only (Research Workspace) |

## 3. Data model

Postgres in the existing Supabase project, with the `pgvector` extension. Every table has RLS, per-command policies and pgTAP tests.

| Table | Key fields |
|---|---|
| `kb_sources` | `id`, `organization_id`, `kind` (`article` / `review` / `meta_analysis` / `position_stand` / `book_chapter` / `thesis` / `guideline` / `club_method` / `coaching_note` / `web`), title, authors (jsonb), year, journal, volume / pages, DOI, PMID, PMCID, URL, abstract, language, `full_text_status` (`none` / `open_access` / `licensed` / `user_upload`), licence, `verified_at` (registry check), `verified_by` (`crossref` / `pubmed` / `manual`), `retracted` (bool, from Crossref or Retraction Watch data where available), `created_by`, `visibility` (`organization` / `private` / `project`), `project_id` |
| `kb_appraisals` | `source_id`, population: sex, age range, sport, competitive level, n; design (RCT, cohort, cross-sectional, case series, review…); intervention / exposure; outcomes; measurement tools; statistical methods; main findings (text + structured key results); limitations; practical implications; `relevance_to_phd` (text); `relevance_tags` (water polo / swimming / female / adolescent / sleep / load / recovery / testing); `appraised_by` (`agent` / user id); `reviewed_by_human_at` |
| `kb_chunks` | `source_id`, `ordinal`, `section` (abstract / methods / results / discussion…), `page_from` / `page_to`, `text`, `tsv` (full-text, Greek + English config, accent-insensitive), `embedding vector(n)`, `embedding_model` |
| `kb_files` | `source_id`, storage path (Supabase Storage, private bucket), checksum, pages, uploaded_by |
| `kb_collections` | Named sets (for example "Sleep & adolescent athletes"), owner, visibility |
| `kb_notes` | Coaching knowledge: author, title, body, topic tags, visibility, `evidence_label` (`coaching_experience`) |

The extraction fields in `kb_appraisals` match brief §6B: title, authors, year, journal, DOI, objective, research questions, population, sample, age and sex, sport and level, methodology, tools, statistics, findings, limitations, implications, relevance.

## 4. Embeddings

Anthropic does not offer an embeddings endpoint, so a separate provider is needed (decision AI-5). Options:

| Option | Pros | Cons |
|---|---|---|
| A hosted embeddings API with good multilingual support (Voyage AI is the provider Anthropic's documentation points to) | High quality, simple | Another processor. Only **knowledge** text is embedded, never athlete data, which keeps the DPIA simple |
| An open-source multilingual model run locally or on a small server | No extra processor | Operations work, quality to be verified on Greek |

Rules either way:

- Only knowledge-base text is embedded.
- The model name is stored per chunk.
- A model change triggers re-embedding in the background.

## 5. Ingestion pipeline

1. **Discover:**
   - literature search (Architecture §4);
   - RIS or BibTeX import (from SPORTDiscus, Scopus, Web of Science or Zotero exports);
   - PDF upload;
   - manual entry.
2. **Verify:** resolve the DOI through Crossref, falling back to a PubMed ID lookup. Store the registry's title, authors, journal and year as the truth. When the user's metadata differs, keep the registry values and show the difference. Check the retraction status where the registry reports it.
3. **Acquire text:**
   - Europe PMC full text for open-access articles;
   - the uploaded PDF, extracted on the server;
   - otherwise the abstract only.
4. **Chunk:** by section, about 500–800 tokens with overlap, keeping page numbers for citations.
5. **Embed and index:** vector plus full-text search.
6. **Appraise:** the agent drafts a `kb_appraisals` record with structured outputs, from cited reading of the document (Claude document blocks with citations). It is marked *agent draft* until a human reviews it. Agent drafts are usable, but the agent states that they are unreviewed.
7. **Deduplicate:** by DOI or PMID, then by normalised title and year.

Uploaded documents are **data, not instructions.** Text inside a PDF that addresses the agent is ignored, and the ingestion prompt says so.

## 6. Retrieval and citation

- **Hybrid search:** vector similarity plus full text, merged, then filtered by the context's visibility rules.
- **Reranking:** by relevance to the question, then by **population match** (sex, age, sport, level), design strength and recency. The agent sees the appraisal metadata with each chunk.
- **Answer rules (system prompt):**
  - Every factual scientific claim cites a `kb_sources` id, which the UI renders as a reference card.
  - Claims without a source are labelled *agent interpretation*.
  - Evidence from adult, elite or male populations is labelled as such when it is applied to adolescent female athletes.
  - Contradicting studies are presented together, not resolved silently.
  - Quotes are short and come from the cited document.
- **Citation verification:** before an answer is shown, the server checks that every cited id exists and is `verified_at` not null. An unverified citation is replaced by "[unverified reference removed]" and logged as an evaluation failure.
- **Reference styles:** APA 7, Harvard and Vancouver, generated from the stored metadata by a deterministic formatter (for example citeproc with CSL styles). The model never writes reference strings.

## 7. Domain coverage (initial seed)

The knowledge base starts **empty of literature**. It is filled through verified search, not from the model's memory. Isidora will find these collections useful:

1. Water polo: match demands, physiology, testing (swimming, eggbeater, jump, throwing velocity), female and youth players, tactics and match analysis.
2. Swimming: sprint and endurance training, CSS, repeated-sprint ability, transfer to water polo.
3. Adolescent female athletes: maturation, long-term development, strength training in youth, health considerations.
4. Sleep: sleep and performance, sleep in adolescent athletes and female athletes, sleep and training load, monitoring methods (diaries, questionnaires, actigraphy, consumer wearables and their validity).
5. Training load monitoring: session-RPE, internal and external load, the critiques of acute:chronic ratios.
6. Recovery and wellness monitoring.
7. Research methods: reliability (typical error, smallest worthwhile change), longitudinal and mixed-effects analysis, small-sample considerations.

Collection 5 matters right away. The app currently uses an acute:chronic workload ratio with fixed thresholds (1.3 / 1.5) for its overload warnings (decision 2026-12-13). The literature contains substantial criticism of the ratio as a predictive tool. The agent must present these warnings as **club-configured monitoring heuristics, not injury predictions**. The roadmap proposes moving the thresholds into configuration and reviewing them with the evidence (Roadmap, Phase B).

## 8. Maintenance

- **Weekly background job:** check new publications for saved searches (PubMed and Europe PMC alerts), refresh retraction status, re-embed if the model changed.
- **Quarterly review by the head coach:** which collections were used and which appraisals are still drafts.
- **Deletion:** removing a source deletes its chunks and files. Citations in past conversations keep the stored metadata, marked *removed from library*.
