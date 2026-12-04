export const fillCounts = (text: string, counts: readonly number[]) => {
  let index = 0;

  return text.replaceAll(/\d+/gu, () => {
    const value = counts[index] ?? 0;
    index += 1;

    return String(value);
  });
};
