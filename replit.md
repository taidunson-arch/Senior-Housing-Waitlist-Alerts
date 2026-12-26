# Senior Housing Early Alerts

Gives a family early notice of senior-only affordable housing in the nine Bay Area counties, Sacramento and Yolo.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (needs PORT set; the workflow provides it)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

Collectors live in `artifacts/api-server/src/lib/housing/`. Sources are checked when someone visits (portals hourly, others every 6 to 24 hours); there is no background job. A listing must be missing from two checks before it is removed or closed, except one a reader rejects on purpose, which goes at once. City and county approvals come from the state's Annual Progress Report data (`approvals.ts`, Sacramento and Yolo only). Those records have no age or homeless field, so only projects with "senior"-type names and lower-income units are kept, and state tax credit filings are used to drop homeless set-asides. The Openhouse monthly PDFs (All County and San Francisco) are found through its housing page and parsed by table borders; if the layout changes, the check fails and the last good listings stay (open ones turn to "Call to ask" about two months after the list date).

## User preferences

- Applicant: one person, 62+, household income under $45,000. Webpage alerts only, shared with family.
- Senior-only housing. Exclude anything with homeless set-asides, including mixed buildings.

## Gotchas

- Raise `CHECK_VERSION` in `lib/housing/index.ts` when a reader's rules change, or published listings keep the old result until the source is next due.
- `xlsx` is installed from `artifacts/api-server/vendor/`: the npm registry copy is outdated, and a URL dependency has no lockfile integrity, which breaks later installs.
- Run `pnpm --filter @workspace/api-server run test` after changing a reader, the duplicate matching or the save rules. If a new monthly edition fails its layout checks, compare it with the saved samples in `artifacts/api-server/test-fixtures/` before loosening a check.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
