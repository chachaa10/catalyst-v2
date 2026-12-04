import type { Snippet } from "svelte";

export type SortDirection = "asc" | "desc";

export interface DataTableSort {
  key: string;
  direction: SortDirection;
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  cell?: Snippet<[T]>;
  class?: string;
  headerClass?: string;

  sortable?: boolean;

  filterable?: boolean;

  filterLabel?: (value: string) => string;
  align?: "left" | "right";
}
