# Accessibility Report — Phase 18

**Date:** 2026-12-12
**Standard:** WCAG 2.1 level AA (axe tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`)
**Bar:** zero serious and zero critical findings on every page, per `docs/phase/phase-18-hardening-and-uat.md` Step 2.

---

## 1. Method

| | |
|---|---|
| Tool | `@axe-core/playwright` (axe-core via Playwright), run against a production build served by `pnpm start` |
| Spec | `tests/e2e/accessibility.spec.ts` — part of the normal `pnpm test:e2e` run, not a one-off script |
| Pages | **58 scans**: `/login` unauthenticated, 54 pages as Kaprodi (every page that role can open, including `/forbidden` and `/halaman-tidak-ditemukan`), and 3 Admin Sistem pages (`/admin/pengguna`, `/admin/referensi`, `/admin/audit`) |
| Per page | `page.goto(route, { waitUntil: 'networkidle' })`, then one full-page `AxeBuilder.analyze()`; findings are split by `impact` and the test fails on any `serious` or `critical` |
| Data | the seeded demo period, so lists, matrices and previews are scanned with real rows rather than empty states |
| Keyboard | scripted in the same spec (§4), not a separate manual script, so it reruns with every suite |
| Responsive | scripted in the same spec (§5) at 1280 / 1024 / 768 px |

The page map is enumerated in the spec itself (`KAPRODI_ROUTES`, `ADMIN_ROUTES`), so a new page added
without a scan entry shows up as a page the report does not cover.

---

## 2. Findings and fixes

Two serious violation types were found on the first full run. No critical finding was found on any page.

### 2.1 `label-content-name-mismatch` — serious, 114 nodes across 57 of the 58 pages

> "Elements must have their visible text as part of their accessible name."

Two shell controls, both present on every signed-in page, which is why one defect each produced 114 nodes:

| Element | What was wrong | Fix |
|---|---|---|
| Notification bell (`notification-bell.component.tsx`) | `aria-label="Notifikasi (3)"` against a visible badge reading `3`. axe strips parentheticals from the accessible name before comparing, so the bracketed count read as absent. | The label is now `Notifikasi: 3` (and the bare word `Notifikasi` at zero), which keeps the digits in the name. The badge also carries `aria-hidden` so a screen reader announces the count once, from the label. |
| User menu (`user-menu.component.tsx`) | `aria-label="Menu pengguna"` against a visible avatar showing the user's initials, which appeared nowhere in the name. | The label is now `Menu pengguna: <initials>`. |

An earlier attempt hid the visible text instead (`aria-hidden` on the badge and on the avatar
initials). The re-run proved that does **not** clear this rule — the finding survived unchanged — so
the accessible name itself had to carry the visible text. Worth knowing before "fixing" it that way
again.

### 2.2 `nested-interactive` — serious, 4 nodes on `/master/cpl-cpmk`

> "Interactive controls must not be nested."

`cpl-cpmk-accordion.component.tsx` rendered the per-CPL **Ubah** button *inside* the accordion
trigger, i.e. a `<button>` inside a `<button>`. Beyond the ARIA violation this is invalid HTML and
keyboard users cannot reliably reach the inner control: the trigger swallows the keys.

Fixed by lifting the button out of the trigger into a sibling flex row, with the status badge
staying inside the trigger, and giving it an `aria-label` of `Ubah <kode>` so the repeated buttons
are distinguishable in a list of controls. The `event.stopPropagation()` the nesting had required is
gone with it.

### 2.3 Focus was never returned to the opener when a sheet or dialog closed

Found by the keyboard pass, not by axe (no automated rule covers it) — a DESIGN §11.5 requirement:
"Sheets and dialogs trap focus, close on Esc, return focus to the opener".

Pressing Escape left focus on `<body>`, so the next Tab started again at the skip link. Two causes,
established by probing `document.activeElement` rather than by reading the components:

1. **Radix's own restoration does not fire in this stack** (`radix-ui` 1.8.1 with React 19.3).
   Closing the Periode submit dialog left focus on `<body>` even though its trigger element was
   still in the document, and even when the dialog had been opened from the keyboard. Focusing that
   same element by hand from the console worked, so nothing was `inert` or `aria-hidden` — the
   restore simply never happened.
2. **For the entry sheets the opener does not even survive the close.** The sheet is addressed by
   the `?entri=` search param, so closing it is a router navigation; the route's `loading.tsx`
   skeleton replaces the page's DOM. A probe tagging the opener before opening found the tag gone
   after the close, so no reference-based restoration could have worked.

Fixed in `entity-sheet.component.tsx`: when the sheet unmounts it waits for the re-rendered screen
(up to 1 s of animation frames), then focuses the work screen's add button by a stable id
(`work-screen-add-button-id.ts`), yielding immediately if anything else has taken focus. The
fallback, for a screen with no add button (read-only or locked period), is the `<main>` region,
which now carries `tabIndex={-1}` so it can actually take focus — that also makes the "Langsung ke
konten utama" skip link land reliably.

The Periode panel, which owns both its triggers and their open state, restores focus itself through
the shared `returnFocusTo` helper — one frame after the close, and only if nothing else has taken
focus by then.

Two deliberate limits, both recorded as **BL-23**:

- For a sheet opened from a table row the opener itself is replaced by the same navigation, so focus
  lands on the add button rather than that row. It is the keyboard-sane landing point: the primary
  control of the list the user is standing in.
- Dialogs other than the Periode pair (`ConfirmDialog`, the history drawer) still rely on Radix and
  therefore still leave focus on `<body>`. A generic fix belongs in `ui/dialog.tsx` / `ui/sheet.tsx`
  or upstream, not in a hardening pass: the two surfaces the phase file names are the ones fixed.

---

## 3. Findings deliberately not fixed

Every serious axe finding on the page map is fixed, and no critical finding was found. One
non-axe gap is left open on purpose: focus return on the dialogs outside the two the phase file
names (§2.3's second limit, **BL-23**).

Findings below `serious` (`moderate` / `minor`) are collected by the spec but do not fail it, per
the phase file's bar of "all serious and critical findings fixed". They are not individually
catalogued here.

---

## 4. Keyboard pass

Scripted end to end in `accessibility.spec.ts` ("keyboard pass: …"), covering the five surfaces the
phase file names — login, an entry sheet with the evidence uploader, the matrix editor, the
verification queue, the submit dialog — plus the unsaved-changes guard and the focus return it also
asks to confirm:

| Surface | What is exercised |
|---|---|
| Login | Email typed, `Tab` to password, `Enter` submits — no pointer used |
| Entry sheet + evidence uploader | `Enter` on the add button opens the sheet; the uploader's "Pilih file" button is reachable inside it |
| Unsaved-changes guard | Escape on a dirty form raises the confirm dialog; "Batal" returns to the sheet with the input intact; "Buang" discards. The route-change guard is exercised separately on `/pengaturan/validasi` with "Tinggalkan" |
| Escape + focus return | A clean Escape closes the sheet and focus lands on the screen's add button (§2.3) |
| Matrix editor | `ArrowRight` moves between checkboxes, and each carries an `aria-label` of the form `<MK> – <PL>` (DESIGN §11.8) |
| Verification queue | Reachable and its heading announced |
| Submit dialog | Opens from "Ajukan & Kunci", Escape closes it and focus returns to the trigger |

Focus rings are the shadcn `focus-visible:ring-[3px] ring-ring/50` token on every control
(DESIGN §11.2); none of the components removes the outline.

---

## 5. Responsive pass

Scripted in the same spec at the three widths DESIGN §12 names, on the shell, a work screen, a
criterion preview and the dashboard:

| Width | Asserted |
|---|---|
| 1280 px | Sidebar at its full width (≥ 240 px); no horizontal overflow on any of the three routes |
| 1024 px | Sidebar collapsed to icons (≤ 72 px); no horizontal overflow |
| 768 px | No sidebar in the layout until the toggle opens it as an overlay, Escape closes it again; an entry sheet opens full-width (≥ 750 px); no horizontal overflow |

"No horizontal overflow" is measured as `documentElement.scrollWidth - window.innerWidth <= 2`,
which allows for sub-pixel rounding only.

---

## 6. Re-running this

```bash
pnpm db:reset && pnpm build
pnpm test:e2e --project=chromium --grep "axe|keyboard pass|responsive pass"
```

A stale `next start` on port 3000 must be stopped first: Playwright's `reuseExistingServer` attaches
to whatever is already listening, which silently scans the previous build.
