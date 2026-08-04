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

Task 1: shared observation contracts — in progress.

## Commits

- Design and implementation plan: pending commit verification.

## Verification log

- Initial repository inspection completed.
- Design self-review completed.
- Plan self-review completed; no placeholder markers found.

## Known risks

- Existing schema is inline in `PostgresStorage` and duplicated in `deploy/init.sql`; migration consolidation must preserve old installations.
- Existing MCP tests are sparse; stdio and Streamable HTTP need explicit integration coverage.
- Docker/OCI verification may depend on local Docker availability.
