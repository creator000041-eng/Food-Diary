# Food Diary overnight QA — December 31, 2026 / January 1, 2027

Window: 23:43–09:00 local (UTC−07:00). Baseline: main `c38b2a5` (app v42). Goal: reproduce and fix significant UI bugs and reliability issues, without scope expansion. No personal diary, keys, pairing credentials, or personal Worker are used; browser work uses isolated synthetic data only. Real iPhone hardware/touch/keyboard/camera and personal Worker performance cannot be confirmed from a desktop cloud browser.

## Initial pass — started 23:45 local
- Baseline full regression suite: passed (search, portions, swipe, pull-to-refresh, date wheels, backup, interrupted sync, scanner fixtures, Worker mock).
- **Reproduced:** navigating to yesterday, moving to History, then pressing + shows an Add food sheet with no indication of the selected logging date. The active day is still yesterday; accidental backdated entries are possible. Similar ambiguity exists when quick-adding from My foods.
- **Root cause:** target day was retained correctly in state but not displayed; the Today selection was initialized at session start and never followed local midnight while a web app was kept open.
- **Fix (v43):** show an explicit date in the Add food and portion-editor headings and My foods list; use a live local-day rollover only for Today, never for a deliberately historical selection or open editor. Refresh on foreground/close and the existing minute check. No changes to record schema or date arithmetic.
- Added deterministic rollover/target-context tests covering same-day, midnight, open editor, historical selection, and hidden document. Full suite, syntax and diff checks passed before deployment; live verification follows.
- Next QA priorities: gesture edge cases/cancellation, narrow viewport and keyboard, portion unit conversion and search result stability, offline/sync/backup regression. Record only reproducible issues; do not churn features.

- **Verified live (23:48 local):** v43 served. From yesterday → History → +, both search and portion editor displayed the same Dec 30 target; a synthetic food was logged only on Dec 30. Search remained open after logging. Removed only the synthetic entry and confirmed Today empty. Code commit: `7387874`. Midnight transition tested with controlled dates; physical iPhone midnight/foreground behavior remains unverified.

## Midnight scheduled pass — 00:18–00:20 local (late wake)
- Baseline main `965739c` / live v43; existing full suite passed.
- **Reproduced deterministically:** Undo after a delayed sync has already restored the same entry inserts a duplicate ID; persistence rejects it and the failed Undo filters out both copies in memory (including the newer restored record). A failed local write also discards the Undo action immediately.
- **Fix (v44):** if the deleted ID already exists, keep its current record. Undo stages a non-mutating copy, restores the exact previous state on failed save, and leaves an enabled retry action. A swipe release targeting a row detached by a re-render cancels safely instead of dereferencing a missing parent.
- Extended touch-handler tests for row detachment and multi-touch; pull-to-refresh tests for claimed horizontal swipes with vertical drift and canceled pulls; new actual Undo-handler regression tests failed on the old implementation and pass with the fix.
- Full regression suite, JS syntax and diff checks passed. Live desktop swipe/undo smoke test follows. No personal data or live sync endpoint used.
- **Verified live (00:21 local):** v44 served after deployment. Isolated unsynced test diary was empty. Logged one synthetic food, confirmed short swipe canceled without deletion, long swipe deleted, Undo restored and persisted after reload, then removed the synthetic row and reloaded to verify empty. Code commit: `08aa4a5`. Touch ownership, detached row, duplicate synced ID and storage-failure branches tested via deterministic handler mocks, not physical iPhone or the user's Worker.

## 1 AM scheduled pass — 01:18–01:21 local (late wake)
- Baseline main `27a0ad1` / live v44. **Reproduced in deployed Chrome:** choose Yesterday from History, reload, and the Diary silently returns to Today despite keeping the selected tab. The next log can land on the wrong date.
- **Fix (v45, `a01620b`):** retain the deliberate active diary date in session storage, with a distinct Today marker that follows local midnight; a new session or invalid/unavailable storage still starts on Today. Copy foods now explicitly displays its destination date (confirmation button also names the day).
- Extended real date-handler regression tests: historical date on reload (failed before fix), Today across midnight, new session, invalid date and blocked storage. Full regression suite, JS syntax and diff checks passed. Local preview was unavailable; deployed version checked directly.
- **Verified live:** v45 served; after selecting Yesterday and refreshing, both Diary and Add food showed Dec 31. One synthetic food logged and remained only on Dec 31 after reload; Today stayed empty and refreshed correctly. Copy foods showed the Jan 1 destination and Dec 31 source; canceled without copying. Removed synthetic entry and reloaded to confirm empty. Device sync Off. No physical iPhone or personal Worker testing.

## 2 AM scheduled pass — 02:18–02:21 local (late wake)
- Baseline main `34cd710` / v45; full suite passed.
- **Reproduced deterministically:** if the first diary write fails, the app retains the unsaved food in memory but the previous stored snapshot is null. Another tab's storage event bypasses the dirty-diary check and silently replaces that unsaved food.
- **Fix (v46, `8134103`):** compare in-memory data against a blank baseline for an entirely new diary, just as pull-to-refresh does. Preserve unsaved local records; explicitly tell the user to export a backup before reloading when local changes are at risk. Clean tabs still adopt external updates; open editors continue to defer them.
- New actual storage-event handler tests demonstrate the pre-fix loss and verify first-write safety, existing-snapshot dirty/clean cases, and an open editor. Full suite, syntax and diff checks passed.
- **Verified live:** v46 served, isolated profile was empty with sync Off. Added one synthetic food in one tab; second tab immediately displayed it and retained it after reload. Opened its editor in the first tab, deleted the synthetic entry in the second, and confirmed the first retained its editor and issued the cross-tab warning. Closed editor and reloaded both to confirm both empty. Failed disk write path was tested deterministically, not on physical hardware. Consider making cross-tab warnings visible inside the active overlay in a later UX pass.
