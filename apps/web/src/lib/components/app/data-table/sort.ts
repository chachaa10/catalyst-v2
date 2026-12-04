import type { RowData } from "@tanstack/svelte-table";

export type SortableValue = boolean | Date | number | string | null | undefined;

export interface SortableRow {
  readonly [key: string]: SortableValue;
}

export type SortablePrimitive = boolean | number | string;

const isSortableRow = (row: RowData): row is RowData & SortableRow =>
  row instanceof Object;

const valueOf = (row: SortableRow, key: string) => row[key];

const isPrimitiveSortValue = (
  value: SortableValue
): value is SortablePrimitive =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean";

export const sortValue = (row: RowData, key: string) => {
  if (!isSortableRow(row)) {
    return "";
  }

  const value = valueOf(row, key);

  if (value instanceof Date) {
    return value.getTime();
  }

  if (isPrimitiveSortValue(value)) {
    return value;
  }

  return "";
};

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

const isNumberSortValue = (value: SortablePrimitive): value is number =>
  typeof value === "number";

const isBooleanSortValue = (value: SortablePrimitive): value is boolean =>
  typeof value === "boolean";

export const compareValues = (
  left: SortablePrimitive,
  right: SortablePrimitive
) => {
  if (isNumberSortValue(left) && isNumberSortValue(right)) {
    return left - right;
  }

  if (isBooleanSortValue(left) && isBooleanSortValue(right)) {
    return Number(left) - Number(right);
  }

  return collator.compare(String(left), String(right));
};
