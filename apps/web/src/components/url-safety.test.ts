import { describe, expect, it } from "vitest";
import { formatAuthError } from "./url-safety";

describe("formatAuthError", () => {
  it("explains account_not_linked with the magic-link workaround", () => {
    expect(formatAuthError("account_not_linked")).toMatch(/email link/i);
  });

  it("falls back to a generic message for unknown codes", () => {
    expect(formatAuthError("something_else")).toBe("Authentication failed. Please try again.");
  });

  it("ignores empty input", () => {
    expect(formatAuthError("  ")).toBeNull();
    expect(formatAuthError(undefined)).toBeNull();
  });
});
