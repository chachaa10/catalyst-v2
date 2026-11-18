/**
 * The register writes a count as an example, for example `18 of 20`.
 * The real counts take the place of the example numbers, in register order.
 * Use it on a count row only, next to `fill` from the register.
 */
export const fillCounts = (text: string, counts: readonly number[]): string => {
  let index = 0;
  return text.replaceAll(/\d+/gu, () => {
    const value = counts[index] ?? 0;
    index += 1;
    return String(value);
  });
};
