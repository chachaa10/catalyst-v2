import { describe, expect, test } from "vitest";

import {
  completeCopyWordCount,
  isCompleteCopy,
  wordsIn,
} from "../src/lib/documents/published-copy.js";

const words = (count: number): string =>
  Array.from({ length: count }, (_value, index) => `word${index}`).join(" ");

describe("the published Terms copy rule", () => {
  test("a placeholder copy does not replace the full document", () => {
    expect(isCompleteCopy("Sample terms for local seed data.")).toBe(false);
    expect(isCompleteCopy("")).toBe(false);
    expect(isCompleteCopy(null)).toBe(false);
    expect(isCompleteCopy(undefined)).toBe(false);
  });

  test("a document at the word limit replaces the built in copy", () => {
    expect(isCompleteCopy(words(completeCopyWordCount - 1))).toBe(false);
    expect(isCompleteCopy(words(completeCopyWordCount))).toBe(true);
    expect(isCompleteCopy(`  ${words(completeCopyWordCount)}  `)).toBe(true);
  });

  test("a count ignores repeated space", () => {
    expect(wordsIn("  one   two\nthree ")).toBe(3);
  });
});
