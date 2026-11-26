/**
 * The value the table sorts by. A column sorts the plain row field that has the
 * same name as the column key. Any other key sorts as an empty string.
 */
export const sortValue = <T>(
  row: T,
  key: string
): string | number | boolean => {
  const value = (row as unknown as Record<string, unknown>)[key];
  if (value instanceof Date) {
    return value.getTime();
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  return "";
};

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

export const compareValues = (
  left: string | number | boolean,
  right: string | number | boolean
): number => {
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }
  if (typeof left === "boolean" && typeof right === "boolean") {
    return Number(left) - Number(right);
  }
  return collator.compare(String(left), String(right));
};
