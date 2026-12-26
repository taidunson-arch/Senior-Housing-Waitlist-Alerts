# Senior Housing Early Alerts

Gives a family early notice of senior-only affordable housing in the nine Bay Area counties, Sacramento and Yolo.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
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

Collectors live in `artifacts/api-server/src/lib/housing/`. Sources are checked when someone visits (at most hourly); there is no background job. City and county approvals come from the state's Annual Progress Report data (`approvals.ts`, Sacramento and Yolo only). Those records have no age or homeless field, so only projects with "senior"-type names and lower-income units are kept, and state tax credit filings are used to drop homeless set-asides. The Openhouse monthly PDFs (All County and San Francisco) are found through its housing page and parsed by table borders; if the layout changes, the check fails and the last good listings stay (open ones turn to "Call to ask" about two months after the list date).

## User preferences

- Applicant: one person, 62+, household income under $45,000. Webpage alerts only, shared with family.
- Senior-only housing. Exclude anything with homeless set-asides, including mixed buildings.

## Gotchas

- Run `pnpm --filter @workspace/api-server run test` after changing the Openhouse reader. If a new monthly edition fails its layout checks, compare it with the saved samples in `artifacts/api-server/test-fixtures/` before loosening a check.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
