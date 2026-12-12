# Phase 19 — Notifications & Scoring

| Sprint | Depends on | PRD | TRD | DESIGN |
|---|---|---|---|---|
| S6 | 15, 16, 18 | FR-17.3 (email/push), §11.1 + D-20 (scoring) | §2 (T20), §5 (#57), §7.2, §7.17, §10.11, §21.1 | §7.2.1 (AccreditationScoreCard), §7.9, §7.10 (Notification Preferences) |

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

## Design decisions resolved before building (`[CONFIRM]`)

1. **Scoring formula (`[CONFIRM A-10]`):** Isolated 6-criterion `0–4` rubric over verified LKPS quantitative indicators and criterion completeness (`compute-accreditation-score.ts`, PRD §11.1), weighted to a `0–400` total (`averageScore = totalScore / 100`). Default weights (`15 / 30 / 20 / 15 / 12 / 8%`) are stored as fallback and overridden via `prodi_setting` key `accreditation_scoring_weights` editable by Kaprodi on `/pengaturan/validasi` so official SALAM INFOKOM weights can be entered without code changes.
2. **Email & Web Push delivery (`TRD §2 T20`):** `nodemailer` (SMTP) + `web-push` (VAPID + `public/sw.js` + `push_subscription` table), automatically routing to an observable in-memory `notificationSandbox` when SMTP/VAPID env vars are unset or `NOTIFICATION_TRANSPORT=sandbox`.
3. **Notification preferences scope:** Both prodi-level delivery settings (`prodi_setting` key `notification_delivery`, Kaprodi on `/pengaturan/validasi`) and per-user preferences (`notification_preference` + `push_subscription` tables, all authenticated users on `/notifikasi` via `UserMenu` "Preferensi Notifikasi").

## Deliverables
- Documentation updates in `docs/PRD.md` (§11.1, FR-17.3, A-10), `docs/TRD.md` (§2, §5, §7.2, §7.17, §10.11, §21.1, §23), and `docs/DESIGN.md` (§7.2.1, §7.9, §7.10).
- **Accreditation scoring vertical:** `src/shared/types/accreditation-score.type.ts`, `src/shared/constants/default-scoring-weights.ts`, `src/shared/schemas/settings/scoring-weights.schema.ts`, `src/backend/features/dashboard/lib/compute-accreditation-score.ts`, `src/backend/features/dashboard/queries/get-accreditation-score.query.ts`, `src/backend/features/settings/queries/get-scoring-weights.query.ts`, `src/backend/features/settings/actions/update-scoring-weights.action.ts`, `src/frontend/features/dashboard/components/accreditation-score-card.component.tsx`, `src/frontend/features/settings/components/scoring-weights-form.component.tsx`.
- **Notification delivery vertical:** `notification_preference` and `push_subscription` Drizzle tables + migration + audit trigger registration (`notification_preference` audited, `push_subscription` excluded), `.env.example` SMTP/VAPID/sandbox vars, `public/sw.js`, shared schemas (`notification-settings.schema.ts`, `notification-preference.schema.ts`, `push-subscription.schema.ts`), queries/actions (`get-notification-settings.query.ts`, `update-notification-settings.action.ts`, `get-my-notification-preferences.query.ts`, `update-my-notification-preferences.action.ts`, `save-push-subscription.action.ts`, `delete-push-subscription.action.ts`), transport + sandbox (`notification-sandbox.ts`, `send-notification-email.ts`, `send-notification-push.ts`, `dispatch-workflow-notification.ts`), and post-commit workflow hooks in `save-entry.ts`, `submit-entry.action.ts`, and `return-entry.action.ts`.
- **UI wiring & routes:** `DashboardScreen` (separate `AccreditationScoreCard` below `IndicatorValuesCard`), `ValidationSettingsScreen` + `NotificationSettingsForm` (alongside `ValidationSettingsForm` and `ScoringWeightsForm`), `NotificationPreferencesScreen` + `NotificationPreferencesPanel` + `app/(app)/notifikasi/page.tsx`, `appRoutes.notifikasi`, and `UserMenu` ("Preferensi Notifikasi", sidebar `nav-items.ts` untouched).

## Steps
1. **Spec & design finalisation:** Document the `[CONFIRM]` 6-criterion 0–4 scoring formula and FR-17.3 delivery rules in `docs/PRD.md`; add `nodemailer`/`web-push`, `/notifikasi`, new file inventories, and `notification_preference`/`push_subscription` tables in `docs/TRD.md`; add `AccreditationScoreCard` and `/notifikasi` UI specs in `docs/DESIGN.md`.
2. **Scoring pure engine & weights settings:** Define `accreditation-score.type.ts`, `default-scoring-weights.ts`, and `scoring-weights.schema.ts` (sum = 100%); implement `computeAccreditationScore` with per-criterion raw inputs; build `getAccreditationScoreQuery` (`dashboard.full`), `getScoringWeightsQuery` (`settings.validation`), `updateScoringWeightsAction` (`settings.validation` + `withActor`), `AccreditationScoreCard`, and `ScoringWeightsForm`.
3. **Notification schema, transport & sandbox:** Add `notification_preference` and `push_subscription` Drizzle tables and SQL migration; register `notification_preference` in `apply-audit-triggers.ts` (exclude `push_subscription`); add SMTP/VAPID/sandbox env vars to `.env.example` and `public/sw.js`; implement `notificationSandbox`, `sendNotificationEmail`, `sendNotificationPush`, and `dispatchWorkflowNotification` (non-blocking, prunes 404/410 push subscriptions, respects both prodi and user preferences).
4. **Notification settings/preferences actions & workflow hooks:** Implement prodi settings (`getNotificationSettingsQuery`, `updateNotificationSettingsAction`) and personal preferences/push actions (`getMyNotificationPreferencesQuery`, `updateMyNotificationPreferencesAction`, `savePushSubscriptionAction`, `deletePushSubscriptionAction`); register the period-independent actions in `lock-enforcement.test.ts`; hook `dispatchWorkflowNotification` after commit in `save-entry.ts` (`submitted`), `submit-entry.action.ts` (`submitted`), and `return-entry.action.ts` (`returned`, with fallback to `submittedBy` when `ownerDosenId` is null).
5. **Screens, navigation & E2E wiring:** Render `AccreditationScoreCard` in `DashboardScreen` below `IndicatorValuesCard`; build `NotificationSettingsForm` and mount `ScoringWeightsForm` + `NotificationSettingsForm` in `ValidationSettingsScreen`; build `NotificationPreferencesPanel`, `NotificationPreferencesScreen`, and `app/(app)/notifikasi/page.tsx`; add `appRoutes.notifikasi` and UserMenu "Preferensi Notifikasi"; add `tests/e2e/notifications-and-scoring.spec.ts`.

## Rules to honour
- Scoring must still show raw inputs somewhere nearby (traceability) — never a bare number with
  no way to see what it was computed from, per this project's general auditability NFR (PRD §12).
- Email/push must not become a second source of truth for notification state; the bell/badge
  counts (Phase 15) stay the live, authoritative read — email/push is a delivery channel for the
  same underlying events, not a new one.
- Follow `CLAUDE.md` §5 naming rules and §4 import boundaries for every new file, same as every
  other phase.

## Tests
- **Unit (`scoring-weights.schema.test.ts`, `compute-accreditation-score.test.ts`):** Weight sum validation (`100%` pass/fail); scoring edge cases: zero data (`0`), partial data, full score (`400`), threshold boundaries for EWMP/DTPR/ratios/waiting time/Infokom/research/publications/PkM, custom weights, and raw-input traceability on every criterion.
- **Integration (`get-accreditation-score.query.test.ts`, `update-scoring-weights.action.test.ts`):** Scoring query over active verified period data and custom weights; Kaprodi-only capability guard and persistence of `accreditation_scoring_weights`.
- **Integration (`dispatch-workflow-notification.test.ts`, `apply-audit-triggers.test.ts`, `lock-enforcement.test.ts`):** `saveEntry`/`submitEntryAction` (`submitted` → Kaprodi) and `returnEntryAction` (`returned` → owner / `submittedBy` fallback) emit observable email & push records via `notificationSandbox`; prodi-level and per-user opt-outs suppress delivery; transport failure never blocks workflow mutations; live bell counts (`getNotificationCountsQuery`) stay authoritative and unchanged; 61 audit triggers with `push_subscription` excluded; period-independent settings/preferences actions allowed when locked.
- **E2E (`tests/e2e/notifications-and-scoring.spec.ts`):** Dashboard `AccreditationScoreCard` visible and visually/textually distinct from `IndicatorValuesCard` with inline raw inputs; Kaprodi updates scoring weights and prodi notification settings on `/pengaturan/validasi` and sees persisted values; user opens `/notifikasi` via UserMenu "Preferensi Notifikasi", toggles email/push preferences, persists across reload, and sees Web Push subscription controls.

## Acceptance checklist
- [x] The scoring formula is sourced from the instrument document (not invented) and documented in a new PRD section. *(Note: exact 2025 LAM INFOKOM APS 2.1 Sarjana numeric criterion weights are gated behind SALAM INFOKOM; per user approval, documented as `[CONFIRM A-10]` in `docs/PRD.md` §11.1 & §14 with configurable `prodi_setting` weights editable by Kaprodi on `/pengaturan/validasi` without code changes.)*
- [x] The scoring section is visually and textually distinct from the raw §11 indicators (no reader could mistake one for the other).
- [x] Email/push delivery is observable in tests without a real provider (a fake/sandbox transport).
- [x] `pnpm verify` and the new E2E coverage pass.
- [x] `docs/phase/README.md` shows all 20 phases accounted for (19 included).

## Verify
```bash
pnpm db:reset && pnpm verify && pnpm test:e2e -- notifications-and-scoring
```
