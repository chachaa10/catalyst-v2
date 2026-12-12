import { Schema } from "effect";
import { describe, expect, it } from "vitest";

import {
  completeCopyWordCount,
  isCompleteCopy,
  wordsIn,
} from "@/lib/documents/published-copy.js";

const words = (count: number) =>
  Array.from(
    Array.from({ length: count }).keys(),
    (index) => `word${index}`
  ).join(" ");

const copyTextSchema = Schema.Union([
  Schema.String,
  Schema.Null,
  Schema.Undefined,
]);

const completeCopyCheck = (text: string | null | undefined) =>
  isCompleteCopy(Schema.decodeSync(copyTextSchema)(text));

const wordCount = (text: string) =>
  wordsIn(Schema.decodeSync(Schema.String)(text));

describe("the published Terms copy rule", () => {
  it("a placeholder copy does not replace the full document", () => {
    expect(completeCopyCheck("Sample terms for local seed data.")).toBeFalsy();
    expect(completeCopyCheck("")).toBeFalsy();
    expect(completeCopyCheck(null)).toBeFalsy();
    expect(completeCopyCheck(undefined)).toBeFalsy();
  });

  it("a document at the word limit replaces the built in copy", () => {
    expect(completeCopyCheck(words(completeCopyWordCount - 1))).toBeFalsy();
    expect(completeCopyCheck(words(completeCopyWordCount))).toBeTruthy();
    expect(
      completeCopyCheck(`  ${words(completeCopyWordCount)}  `)
    ).toBeTruthy();
  });

  it("a count ignores repeated space", () => {
    expect(wordCount("  one   two\nthree ")).toBe(3);
  });
});
