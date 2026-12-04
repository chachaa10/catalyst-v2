import { z } from "zod";

export const completeCopyWordCount = 120;

const copyTextSchema = z.string();

export const wordsIn = (text: string) =>
  text.trim().split(/\s+/u).filter(Boolean).length;

export const isCompleteCopy = (text: string | null | undefined) => {
  const parsed = copyTextSchema.safeParse(text);

  return parsed.success && wordsIn(parsed.data) >= completeCopyWordCount;
};
