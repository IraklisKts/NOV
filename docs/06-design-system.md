# 06 — UI/UX Design System

## 1. Principles

1. **Poolside-first.** Coaches use it standing at the pool, often wet hands, sun glare, one hand busy. Big targets, high contrast, few taps.
2. **Calm and professional.** Navy and white, little decoration; colour carries meaning (status, outcomes), not ornament.
3. **Data you can trust.** Numbers always show context (n, denominator, date range). Empty and partial data are labelled, never hidden.
4. **Greek first.** Layouts are tested with Greek text, which is ~20–30% longer than English and uses accented capitals rarely (Greek UI convention: avoid ALL-CAPS labels because accents are dropped — use sentence case).
5. **Consistency over novelty.** shadcn/ui primitives, one way to do each thing.

## 2. Colour tokens

Defined as CSS variables (OKLCH in Tailwind v4 theme) with light and dark values. NOV's official colours to be confirmed with the club (open question Q15); the palette below is a neutral navy proposal.

| Token | Light | Dark | Use |
|-------|-------|------|-----|
| `--background` | `#FFFFFF` | `#0B1220` | page |
| `--surface` | `#F5F7FA` | `#111A2E` | cards, sidebar |
| `--border` | `#E2E8F0` | `#1E2A44` | dividers |
| `--foreground` | `#0F172A` | `#E6EBF5` | text |
| `--muted-foreground` | `#5B6779` | `#93A0B8` | secondary text |
| `--primary` (navy) | `#0B2A5B` | `#4C7FD9` | primary buttons, active nav |
| `--primary-deep` | `#071C3D` | `#2B5BB5` | sidebar background (light mode) |
| `--accent` (pool aqua) | `#0EA5B7` | `#22C3D6` | highlights, focus ring, selected |
| `--success` | `#15803D` | `#22C55E` | present, goal, win |
| `--warning` | `#B45309` | `#F59E0B` | late, exclusion |
| `--danger` | `#B91C1C` | `#EF4444` | absent, missed, loss, destructive |
| `--info` | `#1D4ED8` | `#60A5FA` | excused, saved |

**Semantic mappings** (one meaning per colour across the app):
- Attendance: present = success, late = warning, absent = danger, excused = info.
- Shot outcomes (shot maps): goal = success, saved = info, missed = muted grey, blocked = warning, post = purple `#7C3AED`.
- Match result chips: W = success, D = muted, L = danger.
- Tactical board: own caps white/navy, opponent caps blue/aqua (configurable to match real cap colours), goalkeepers red caps (as in real water polo).

Never use colour alone — always pair with text or an icon (accessibility, colour blindness).

## 3. Typography

- Font: **Inter** (has full Greek support) via `next/font`, fallback system UI. Tabular numbers (`font-variant-numeric: tabular-nums`) for stats and clocks.
- Scale: 12 / 14 (body default) / 16 / 18 / 20 / 24 / 30 / 36. Live-match buttons use 20–24 px labels.
- Sentence case everywhere; no uppercase transforms on Greek text.

## 4. Layout & spacing

- 4 px base grid (Tailwind default). Card padding 16–24 px. Radius 8 px (cards), 6 px (inputs), full (status chips, cap tokens).
- Breakpoints: `sm` 640 (phone landscape), `md` 768 (tablet portrait), `lg` 1024 (tablet landscape / small laptop), `xl` 1280.
- Desktop: 260 px sidebar (collapsible to 72 px icons) + top bar + content max-width 1440.
- Tablet: sidebar collapsed by default; tactical board and live match use the full screen `(focus)` layout.
- Mobile: bottom navigation (Dashboard, Training, Matches, Athletes, More), cards instead of wide tables. "More" opens a sheet with every other section, the language and signing out.

## 5. Components (built on shadcn/ui)

| Component | Notes |
|-----------|-------|
| `AppShell`, `Sidebar`, `TopBar`, `TeamSeasonSwitcher` | Context-aware navigation |
| `PageHeader` | title, breadcrumbs, primary action |
| `StatCard` | value, label, delta, sparkline (Recharts) |
| `DataTable` | TanStack Table: sort, filter, column visibility, pagination, CSV export button; collapses to card list on mobile |
| `AthleteAvatar` | photo (signed URL) or initials; cap-number badge |
| `CapToken` | round cap with number; used in rosters, lineups and the tactical board legend |
| `StatusBadge` | attendance/match/athlete statuses with semantic colours + icons |
| `AttendanceToggle` | 4-state segmented control, 48 px targets, swipe-friendly |
| `CalendarWeek`, `CalendarMonth`, `AgendaList` | sessions + matches |
| `EmptyState`, `ErrorState`, `LoadingSkeleton` | required for every data view |
| `ConfirmDialog` | destructive actions, with typed confirmation for erasure |
| `FormField` set | RHF + Zod; inline errors in the user's language |
| `EventPad` (P3) | live-match grid of large buttons (≥ 64 px), player picker by cap number |
| `PoolCanvas` (P2) | Konva pool geometry shared by tactics, shot maps and event location |
| Charts | `BarChart`, `LineTrend`, `StackedBar`, `ShotMap`, `Heatmap` — themed wrappers |

## 6. Key screen concepts

**Match preparation (P1):** two columns — left: team-season roster with position and default cap, tap to add to the match roster (counter `11 / roster_max`); right: the match roster, each row with cap number input, *starter* toggle and *GK* toggle; a validation panel lists errors (blocking finalisation) and warnings; tabs for opponent information and pre-match notes; buttons «Αποθήκευση» (save draft) and «Οριστικοποίηση» (finalise).

**Dashboard (coach):** row of stat cards (athletes, next session countdown, next match, attendance 30d) → "Today" agenda → recent results → attendance trend chart → announcements → quick actions.

**Attendance (poolside, phone/tablet):** list of roster athletes with photo + cap; tap cycles Present → Late → Absent → Excused, or segmented control; "Όλες παρούσες" (mark all present) at top; autosaves each change with offline-tolerant retry; counter at top (e.g. 14/16 παρούσες).

**Live match (tablet landscape):**
```
┌──────────────────────────────────────────────────────────────┐
│ ΝΟΒ 7 – 5 ΟΣΦΠ     Π3   04:32 ▶︎❚❚     Σύνδεση: ● offline (3)  │
├───────────────┬──────────────────────────────┬───────────────┤
│ OUR CAPS      │  EVENT BUTTONS (2-tap flow)  │  EVENT LOG    │
│ 1 2 3 4 5 6 7 │  Γκολ  Σουτ-απόκρ. Άουτ  Μπλοκ│  04:40 #5 Γκολ │
│ 8 9 10 11 12  │  Αποβολή  Κέρδ. αποβ. Πέναλτι │  05:02 #9 Κλέψ.│
│ 13 14 15      │  Κλέψιμο  Λάθος  Τάιμ άουτ    │  [Αναίρεση]    │
│ [Opponent]    │  Situation: Ισοπαλ.|6v5|5v6|Αντ│               │
└───────────────┴──────────────────────────────┴───────────────┘
```
Flow: tap event → tap cap (or cap → event); optional third tap for location on a mini pool. Undo always visible. Sync status always visible.

**Tactical board (tablet/desktop):** canvas centre; left tool rail (select, player, opponent, GK, ball, arrow, pass, zone, text); right panel for frames timeline and properties; top: preset picker, undo/redo, play animation, export.

## 7. Interaction & accessibility rules

- Touch targets ≥ 44 px (≥ 64 px on live match). Spacing between destructive and primary actions.
- Keyboard: full keyboard navigation on desktop; shortcuts on the tactical board (V, P, A, T, Ctrl+Z/Y) and live match (number keys for caps).
- Focus rings visible (accent colour). Contrast ≥ 4.5:1 for text.
- Every async view: skeleton while loading, explicit empty state with a next action, error state with retry.
- Optimistic UI only where safe (attendance, events); otherwise show pending state.
- Dates in Greek format (`Τρί 2 Δεκ 2026, 18:30`); 24-hour clock; week starts Monday.
- Dark mode supported (useful indoors at night matches), defaults to system.

## 8. Localisation conventions

- Message keys namespaced by feature: `athletes.form.firstName`, `attendance.status.present`.
- ICU plurals and gender select (Greek has gendered nouns: «παρούσα/παρών»).
- Water-polo terminology glossary (el ↔ en) maintained in `docs/glossary.md`, agreed with coaches before strings are finalised — e.g. αποβολή = exclusion, κέντρο = centre forward, αντεπίθεση = counterattack, παίκτρια παραπάνω = man-up.
