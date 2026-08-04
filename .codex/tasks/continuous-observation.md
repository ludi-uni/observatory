# Observatory Continuous Observation Task State

## Objective

Extend Observatory into a continuously usable, evidence-backed observation layer while preserving legacy HTTP/MCP contracts and keeping DOLL responsibilities outside this repository.

## Scope

- Included: shared contracts, profiles, staged observation, source policy, freshness, structured claims/evidence, partial diagnostics, changes, novelty, clustering, consensus, discovery, search, jobs, MCP tools, migrations, docs, Compose/OCI, compatibility verification.
- Excluded: DOLL personality, interest/final safety decisions, Growth/Relationship/Memory writes, posting, conversation management, scheduler management, generic RAG database.

## Acceptance criteria

- Legacy `{topic}` observe and all existing fields remain available.
- New APIs/MCP tools and structured fields are validated and tested.
- Existing SSRF/auth/rate/concurrency protections remain intact.
- Migrations are forward-only, idempotent, preserve existing data, and work for local/OCI.
- Final verification records actual command output and limitations.

## Current phase

Task 12: end-to-end compatibility and final verification — in progress.

## Commits

- Design and implementation plan: `21a1ae7`.
- Shared observation contracts: pending commit verification.
- Profiles, context policy, fingerprints: pending commit verification.
- Freshness, source policy, metadata, planner: pending commit verification.
- Structured claims/evidence and partial execution diagnostics: pending commit verification.
- Migration runner and storage model: pending commit verification.
- Observe engine depth/budget/profile integration: pending commit verification.
- Consensus, changes, novelty, and event clustering: pending commit verification.
- Discovery and advanced observation search: pending commit verification.
- PostgreSQL asynchronous jobs: pending commit verification.
- MCP tools and transport compatibility: pending commit verification.
- Compose, OCI, security, OpenAPI, and user documentation: pending commit verification.

## Verification log

- Initial repository inspection completed.
- Design self-review completed.
- Plan self-review completed; no placeholder markers found.
- Task 1 red test confirmed missing extended type exports and request fields.
- Task 1 typecheck/build passed after adding shared contracts.
- Task 2 red tests confirmed missing registry, fingerprint, and context policy modules.
- Task 2 focused tests: 8 passed; full Service tests: 20 passed; typecheck/build passed.
- Task 3 red tests confirmed missing source-policy, freshness, metadata, and planner modules.
- Task 3 focused tests: 8 passed; full Service tests: 28 passed; typecheck/build passed.
- Task 4 red tests confirmed missing claims and execution modules.
- Task 4 focused tests: 3 passed; full Service tests: 31 passed; types/service typecheck and builds passed.
- Task 5 red tests confirmed missing migration runner and MemoryStorage observation IDs.
- Task 5 focused tests: 5 passed; full Service tests: 34 passed; typecheck/build passed.
- Task 6 red test confirmed metadata depth must skip fetch.
- Task 6 app tests: 3 passed; full Service tests: 35 passed; typecheck/build passed.
- Task 7 red tests confirmed missing change, novelty, clustering, and consensus modules.
- Task 7 focused tests: 5 passed; app tests: 4 passed; full Service tests: 41 passed; typecheck passed.
- Task 8 red tests confirmed missing discovery ranking/service and search storage boundary.
- Task 8 focused tests: 3 passed; full Service tests: 44 passed; types/service typecheck passed.
- Task 9 red tests confirmed missing job lifecycle/store/worker behavior.
- Task 9 focused tests: 2 passed; app tests: 5 passed; full Service tests: 47 passed; typecheck/build passed.
- Task 10 MCP and root build passed; initial lint warning was fixed and final lint passed.
- Task 11 docs/Compose/OpenAPI/security updates completed; Service tests 47 passed, root lint/build passed.
- Docker compose config returned success with Docker config permission warnings.

## Known risks

- Existing schema is inline in `PostgresStorage` and duplicated in `deploy/init.sql`; migration consolidation must preserve old installations.
- Existing MCP tests are sparse; stdio and Streamable HTTP need explicit integration coverage.
- Docker/OCI verification may depend on local Docker availability.
