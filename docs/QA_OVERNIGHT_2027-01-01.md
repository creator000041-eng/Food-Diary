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
