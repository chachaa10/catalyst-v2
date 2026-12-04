import type {
  OjtAggregate,
  OjtStatusTotals,
  PlacementStatus,
} from "./ojt-aggregate";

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

const cell = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : String(value);

const totalsCells = (totals: OjtStatusTotals) => [
  cell(totals.placements),
  cell(totals.active),
  cell(totals.completed),
  cell(totals.ended),
  cell(totals.recordedMinutes),
];

export interface OjtAggregateCsv {
  header: string[];
  rows: string[][];

  filename: string;
}

export const ojtAggregateCsv = (
  aggregate: OjtAggregate,
  now: Date,
  filter?: { status?: PlacementStatus | null }
) => {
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

  const suffix = filter?.status ? `-${filter.status}` : "";

  return {
    filename: `ojt-aggregate-${now.toISOString().slice(0, 10)}${suffix}.csv`,
    header: [...ojtAggregateHeader],
    rows: [...programRows, ...termRows, totalRow],
  } satisfies OjtAggregateCsv;
};
