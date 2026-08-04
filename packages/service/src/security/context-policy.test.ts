import { describe, expect, it } from "vitest";
import { assertSafeObservationContext } from "./context-policy.js";

describe("observation context policy", () => {
  it("accepts bounded operational context", () => {
    expect(
      assertSafeObservationContext({ consumer: "doll", purpose: "daily_topic_generation" }),
    ).toEqual({ consumer: "doll", purpose: "daily_topic_generation" });
  });

  it("rejects credential-like values", () => {
    expect(() =>
      assertSafeObservationContext({ purpose: "Authorization: Bearer secret-value" }),
    ).toThrowError("INVALID_CONTEXT");
  });
});
