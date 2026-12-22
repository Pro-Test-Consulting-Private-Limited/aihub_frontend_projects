# Baselines

Recorded on branch `multitenancy` at `d84bdcf`, before later changes.

| Check | Command | Baseline |
|---|---|---|
| Lint | `npm run lint` (`eslint app --max-warnings 0`) | 163 problems: 119 errors, 44 warnings |
| Tests | `npm test` (`vitest run`) | 280 tests, 1 failing: `app/lib/sit-sanitize-text.test.ts` > "scans sit-v2 UI source strings and fails on U+2014/U+2013/U+2192 outside comments" |
| Build | `npm run build` | passed |

The failing test was fixed by replacing the U+2014 placeholder in `app/components/app-atlas/sit-v2/sit-v2-grid.tsx` with a hyphen. After that fix, `npm test` reports 280 passed and 0 failed.

`lint-baseline.json` stores the problem count for each ESLint rule. `npm run lint:ratchet` fails when any rule has more problems than its baseline count, or when a rule that had no problems starts reporting any.
