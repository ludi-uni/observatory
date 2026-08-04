import type { ServiceErrorCode } from "@observatory/types";

export class ObservationError extends Error {
  constructor(readonly code: ServiceErrorCode, options?: { cause?: unknown }) {
    super(code);
    this.name = "ObservationError";
    if (options?.cause) this.cause = options.cause;
  }
}
