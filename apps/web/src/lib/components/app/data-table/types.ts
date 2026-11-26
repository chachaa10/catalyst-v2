import type { Snippet } from "svelte";

export type SortDirection = "asc" | "desc";

export interface DataTableSort {
  key: string;
  direction: SortDirection;
}

export interface DataTableColumn<T> {
  /** Column id. A sortable column sorts the plain row field with this name. */
  key: string;
  header: string;
  cell?: Snippet<[T]>;
  class?: string;
  headerClass?: string;
  /** Draw a sort control in the header. The table sorts the loaded rows. */
  sortable?: boolean;
  /**
   * Draw a filter control above the table. The control lists the distinct
   * values of the row field named by the key.
   */
  filterable?: boolean;
  /** Format a filter value for the control. Defaults to the raw value. */
  filterLabel?: (value: string) => string;
  align?: "left" | "right";
}
