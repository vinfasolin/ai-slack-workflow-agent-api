import { describe, expect, it } from "vitest";
import { normalizeWhitespace, truncateText } from "../../src/shared/utils/text.util";

describe("text utilities", () => {
  it("normalizes whitespace", () => {
    expect(normalizeWhitespace(" hello\n\n world   ")).toBe("hello world");
  });

  it("truncates long text", () => {
    expect(truncateText("abcdef", 5)).toBe("ab...");
  });
});
