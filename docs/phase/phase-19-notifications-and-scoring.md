# Phase 19 — Notifications & Scoring

| Sprint | Depends on | PRD | TRD | DESIGN |
|---|---|---|---|---|
| S6 | 15, 16 | FR-17.3 (email/push), §11 + D-20 (scoring) | §7.17 (`notifications`, file list incomplete — see below) | none yet — see below |

## Goal
Two deliverables that were permanently out of scope through Phase 15 and are now in scope by D-20
(`docs/PRD.md` §5): email/push delivery for the existing notification events, and a new,
separately-labelled accreditation-scoring section on the dashboard.

## Read first
PRD §1.3 (non-goals, as amended by D-20), §2 (scope table), §5 D-01/D-02/D-20, §11 (dashboard
indicators), FR-17 · TRD §7.2 (dashboard), §7.17 (notifications) · `docs/phase/
phase-15-dashboard-and-notifications.md` (the existing dashboard/notification spine this phase
extends, not replaces).

## Out of scope
- Replacing or recolouring the raw §11 indicators — scoring is an additional section, not a
  retrofit (PRD §11's own amendment).
- SSO and the other items still listed under PRD §2 "Future scope" — unaffected by D-20.
- Anything LED-related or multi-prodi — D-20 does not touch those parts of D-01.

## Open design decisions this phase must settle before building `[CONFIRM]`

This phase was added directly to the plan without the usual PRD elaboration pass the other 18
phases went through (each of those has its formulas, UI copy and file list fully specified
before the phase file was written). The following are genuinely undecided and must be resolved
— with the Kaprodi/dospem where the question is about the instrument or thesis scope, not
guessed — before Steps below can be written precisely:

- **Scoring formula.** LAM INFOKOM's APS 2.1 scoring weights per criterion/sub-criterion are not
  in this PRD anywhere (D-01/D-02 removed them on purpose). They must be sourced from the
  instrument document and added to a new PRD section before `compute-accreditation-score.ts` (or
  similar) can be written — §11's existing `computeIndicatorValues` has no weighting logic to
  reuse, since its own values are raw numbers by design.
- **Email/push delivery mechanism.** PRD §1.3 non-goal 3 (ex-item 4) still says "no SSO" but no
  longer excludes email; however, no SMTP/push provider is chosen anywhere in TRD §2
  (dependencies) or `.env.example`. Needs a TRD §2 addition (library/service choice) before
  `send-notification-email.ts` (or similar) can be written.

## Deliverables (to be finalised once the open decisions above are resolved)
- A new PRD section documenting the chosen scoring formula, with its own table of weights per
  criterion — analogous to how §11 documents indicator formulas today.
- `compute-accreditation-score.ts` (name per `CLAUDE.md` §5 helper convention) + unit tests
  (normal case, a criterion with zero completeness, the full-score case).
- A new, labelled dashboard section/card showing the score, visually distinct from
  `IndicatorValuesCard` (DESIGN needs a new subsection here — none exists yet).
- A TRD §2 entry for the chosen email/push provider, plus `backend/features/notifications/`
  additions (e.g. `send-notification-email.ts`) extending TRD §7.17's current one-file list.
- Settings/config for notification delivery (who receives what, at minimum Kaprodi for submitted
  entries and the entry's owner for returned entries, mirroring FR-17.1's existing count logic).

## Steps
Not written yet — depends on the open decisions above. Whoever starts this phase resolves those
first (stop and ask the Kaprodi/dospem per `CLAUDE.md` §10 if the scoring formula or instrument
mapping is ambiguous), writes the PRD/TRD/DESIGN additions those decisions require, and only then
writes this section following the pattern of `docs/phase/phase-15-dashboard-and-notifications.md`
("Steps" as small, testable, numbered Server Action / query / component units).

## Rules to honour
- Scoring must still show raw inputs somewhere nearby (traceability) — never a bare number with
  no way to see what it was computed from, per this project's general auditability NFR (PRD §12).
- Email/push must not become a second source of truth for notification state; the bell/badge
  counts (Phase 15) stay the live, authoritative read — email/push is a delivery channel for the
  same underlying events, not a new one.
- Follow `CLAUDE.md` §5 naming rules and §4 import boundaries for every new file, same as every
  other phase.

## Tests
Not written yet — depends on Steps above. At minimum: unit tests for the scoring formula (one
case per weighting edge: zero data, partial data, full data); an integration test that a
submitted/returned event actually triggers a delivery attempt; an E2E spec extending
`dashboard.spec.ts`'s pattern for the new scoring section's visibility by role.

## Acceptance checklist
- [ ] The scoring formula is sourced from the instrument document (not invented) and documented in a new PRD section.
- [ ] The scoring section is visually and textually distinct from the raw §11 indicators (no reader could mistake one for the other).
- [ ] Email/push delivery is observable in tests without a real provider (a fake/sandbox transport).
- [ ] `pnpm verify` and the new E2E coverage pass.
- [ ] `docs/phase/README.md` shows all 20 phases accounted for (19 included).

## Verify
```bash
pnpm db:reset && pnpm verify && pnpm test:e2e -- notifications-and-scoring
```
