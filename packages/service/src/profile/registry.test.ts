import { describe, expect, it } from "vitest";
import type { ObserveRequest } from "@observatory/types";
import { ProfileRegistry, mergeObservationOptions } from "./registry.js";

describe("ProfileRegistry", () => {
  it("resolves default and allows request fields to override it", () => {
    const registry = new ProfileRegistry({
      profiles: {
        default: { name: "default", depth: "standard", budget: { maxSources: 5 } },
        shallow: { name: "shallow", depth: "shallow" },
      },
    });
    const resolved = mergeObservationOptions(registry.resolve("default"), {
      topic: "topic",
      depth: "metadata",
      budget: { maxSources: 2 },
    });
    expect(resolved.depth).toBe("metadata");
    expect(resolved.budget).toEqual({ maxSources: 2 });
  });

  it("rejects an unknown profile", () => {
    const registry = new ProfileRegistry({ profiles: { default: { name: "default" } } });
    expect(() => registry.resolve("missing")).toThrowError("PROFILE_NOT_FOUND");
  });

  it("rejects malformed profile values at construction", () => {
    expect(
      () =>
        new ProfileRegistry({
          profiles: { default: { name: "wrong", depth: "invalid" as never } },
        }),
    ).toThrowError("INVALID_PROFILE");
  });

  it("keeps the legacy request valid", () => {
    const request: ObserveRequest = { topic: "legacy" };
    expect(request.topic).toBe("legacy");
  });
});
