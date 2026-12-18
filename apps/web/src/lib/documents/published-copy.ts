import { Result, Schema } from "effect";

export const completeCopyWordCount = 120;

const copyTextSchema = Schema.String;

export const wordsIn = (text: string) =>
  text.trim().split(/\s+/u).filter(Boolean).length;

export const isCompleteCopy = (text: string | null | undefined) => {
  const parsed = Schema.decodeUnknownResult(copyTextSchema)(text);

  return (
    Result.isSuccess(parsed) && wordsIn(parsed.success) >= completeCopyWordCount
  );
};
