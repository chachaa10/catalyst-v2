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
  align?: "left" | "right";
}
