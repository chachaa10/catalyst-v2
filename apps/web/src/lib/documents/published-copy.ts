/**
 * The rule that keeps the page complete. A published copy short enough to be a
 * placeholder does not replace the built in document.
 */
export const completeCopyWordCount = 120;

export const wordsIn = (text: string): number =>
  text.trim().split(/\s+/u).filter(Boolean).length;

export const isCompleteCopy = (text: string | null | undefined): boolean =>
  typeof text === "string" && wordsIn(text) >= completeCopyWordCount;
