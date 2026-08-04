import { describe, expect, it } from "vitest";
import { CONTINUOUS_OBSERVATION_MIGRATION, serializeJsonb } from "./migrations.js";

describe("continuous observation migration", () => {
  it("is idempotent and retains legacy tables while adding searchable entities", () => {
    expect(CONTINUOUS_OBSERVATION_MIGRATION).toContain("CREATE TABLE IF NOT EXISTS observations");
    expect(CONTINUOUS_OBSERVATION_MIGRATION).toContain("observation_claims");
    expect(CONTINUOUS_OBSERVATION_MIGRATION).toContain("observation_jobs");
    expect(CONTINUOUS_OBSERVATION_MIGRATION).toContain("CREATE INDEX IF NOT EXISTS");
    expect(CONTINUOUS_OBSERVATION_MIGRATION).toContain("TIMESTAMPTZ");
  });

  it("serializes JSONB exactly once", () => {
    expect(serializeJsonb({ claims: [{ id: "claim-1" }] })).toBe(
      '{"claims":[{"id":"claim-1"}]}',
    );
  });
});
