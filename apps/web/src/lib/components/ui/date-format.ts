export const isFormatFunction = (
  value: unknown
): value is (part: number) => string => typeof value === "function";
