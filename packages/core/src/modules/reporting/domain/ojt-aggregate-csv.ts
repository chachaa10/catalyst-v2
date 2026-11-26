import type { OjtAggregate, OjtStatusTotals } from "./ojt-aggregate";

/**
 * The CSV for the Admin OJT totals.
 * The screen reads the same aggregate value, so a cell cannot drift from the
 * screen. The rows hold whole counts and integer minutes, and no student row.
 */
export const ojtAggregateHeader = [
  "Scope",
  "Code",
  "Placements",
  "Active",
  "Completed",
  "Ended",
  "Recorded minutes",
  "Target minutes",
] as const;

const cell = (value: number | null | undefined): string =>
  value === null || value === undefined ? "" : String(value);

const totalsCells = (totals: OjtStatusTotals): string[] => [
  cell(totals.placements),
  cell(totals.active),
  cell(totals.completed),
  cell(totals.ended),
  cell(totals.recordedMinutes),
];

export interface OjtAggregateCsv {
  header: string[];
  rows: string[][];
  /** The file name carries the run time, so two exports never collide. */
  filename: string;
}

export const ojtAggregateCsv = (
  aggregate: OjtAggregate,
  now: Date
): OjtAggregateCsv => {
  const programRows = aggregate.byProgram.map((row) => [
    "Program",
    row.programCode,
    ...totalsCells(row),
    cell(row.targetMinutes),
  ]);
  const termRows = aggregate.byTerm.map((row) => [
    "Term",
    row.termCode,
    ...totalsCells(row),
    "",
  ]);
  const totalRow = [
    "Total",
    "All programs",
    ...totalsCells(aggregate.totals),
    "",
  ];
  return {
    filename: `ojt-aggregate-${now.toISOString().slice(0, 10)}.csv`,
    header: [...ojtAggregateHeader],
    rows: [...programRows, ...termRows, totalRow],
  };
};
