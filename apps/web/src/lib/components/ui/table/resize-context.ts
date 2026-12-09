import { createContext } from "svelte";

export interface TableResize {
  nextColumn: () => number;
  setWidth: (index: number, width: number) => void;
  widthOf: (index: number) => number | undefined;
}

export const [getTableResize, setTableResize] = createContext<TableResize>();
