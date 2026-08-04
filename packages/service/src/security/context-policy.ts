import type { ObservationContext } from "@observatory/types";
import { ObservationError } from "../errors.js";

const MAX_CONTEXT_STRING = 256;
const MAX_TAGS = 32;
const SECRET_PATTERN = /(authorization|api[_-]?key|password|secret|token)\s*[:=]/i;

export function assertSafeObservationContext(
  context: ObservationContext | undefined,
): ObservationContext | undefined {
  if (!context) return undefined;
  const values = Object.values(context).flatMap((value) =>
    Array.isArray(value) ? value : value === undefined ? [] : [value],
  );
  if (values.some((value) => typeof value !== "string" || value.length > MAX_CONTEXT_STRING)) {
    throw new ObservationError("INVALID_CONTEXT");
  }
  if (values.some((value) => SECRET_PATTERN.test(value))) {
    throw new ObservationError("INVALID_CONTEXT");
  }
  if (context.tags && context.tags.length > MAX_TAGS) {
    throw new ObservationError("INVALID_CONTEXT");
  }
  return context;
}
