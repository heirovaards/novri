/**
 * DOM id of a work screen's "Tambah" button (`TableWorkHeader`).
 *
 * Shared because `EntitySheet` has to find that button again by id after the sheet closes: closing
 * clears the `?entri=` search param, which is a router navigation, and the route's `loading.tsx`
 * skeleton replaces the page's DOM — so the element Radix captured as the opener no longer exists
 * and its own focus restoration would land on `<body>` (DESIGN §11.5).
 */
export const workScreenAddButtonId = 'tambah-entri';
