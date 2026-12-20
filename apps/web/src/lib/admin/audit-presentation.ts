import { formatDateTime, formatStatus, matchCount } from "./format.ts";

export interface AuditRecord {
  action: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  createdAt: string;
  id: string;
  outcome: string;
  reason: string | null;
  targetId: string | null;
  targetType: string;
}

export interface AuditTableColumn<Row> {
  align?: "right";
  fixed?: boolean;
  id: string;
  label: string;
  sortable?: boolean;
  value: (row: Row) => string | number;
}

export interface AuditFilterOption {
  label: string;
  value: string;
}

export interface AuditFilterValues {
  action: string;
  actorId: string;
  from: string;
  outcome: string;
  targetId: string;
  targetType: string;
  to: string;
}

export type AuditRead =
  | { message?: string; ok: false }
  | { ok: true; value: readonly AuditRecord[] };

export interface AuditListInput extends AuditFilterValues {
  audit: AuditRead;
  limit: number;
  page: number;
  pageCount: number;
  targetTypes: readonly string[];
  total: number;
}

export type AuditCell =
  | { kind: "actor"; name: string; role: string | null }
  | { kind: "code"; text: string }
  | { kind: "reason"; empty: boolean; text: string }
  | { kind: "status"; label: string }
  | { kind: "target"; targetId: string | null; typeLabel: string }
  | { kind: "text"; text: string };

export interface AuditListView {
  cell: (row: AuditRecord, columnId: string) => AuditCell;
  columns: readonly AuditTableColumn<AuditRecord>[];
  filter: AuditFilterValues;
  hasActiveFilters: boolean;
  nextHref: string | null;
  outcomeOptions: readonly AuditFilterOption[];
  page: number;
  pageCount: number;
  previousHref: string | null;
  resultLabel: string;
  rows: AuditRecord[];
  targetTypeOptions: readonly AuditFilterOption[];
}

export const auditOutcomeOptions: readonly AuditFilterOption[] = [
  { label: "All outcomes", value: "" },
  { label: "Done", value: "done" },
  { label: "Denied", value: "denied" },
  { label: "Failed", value: "failed" },
];

export const auditTargetTypeOptions = (targetTypes: readonly string[]) => {
  const options: AuditFilterOption[] = [
    { label: "All types", value: "" },
    ...targetTypes.map((value) => ({ label: formatStatus(value), value })),
  ];

  return options;
};

export const auditFilterValues = (input: AuditFilterValues) => {
  const values: AuditFilterValues = {
    action: input.action,
    actorId: input.actorId,
    from: input.from,
    outcome: input.outcome,
    targetId: input.targetId,
    targetType: input.targetType,
    to: input.to,
  };

  return values;
};

export const syncAuditFilterValues = (
  current: AuditFilterValues,
  next: AuditFilterValues
) =>
  current.action === next.action &&
  current.actorId === next.actorId &&
  current.from === next.from &&
  current.outcome === next.outcome &&
  current.targetId === next.targetId &&
  current.targetType === next.targetType &&
  current.to === next.to
    ? current
    : { ...next };

export const hasAuditFilters = (filter: AuditFilterValues) =>
  Boolean(filter.action) ||
  Boolean(filter.actorId) ||
  Boolean(filter.from) ||
  Boolean(filter.outcome) ||
  Boolean(filter.targetId) ||
  Boolean(filter.targetType) ||
  Boolean(filter.to);

export const auditPageHref = (
  filter: AuditFilterValues,
  target: number,
  limit: number
) => {
  const params = new URLSearchParams();

  if (filter.action) {
    params.set("action", filter.action);
  }

  if (filter.actorId) {
    params.set("actorId", filter.actorId);
  }

  if (filter.from) {
    params.set("from", filter.from);
  }

  if (filter.outcome) {
    params.set("outcome", filter.outcome);
  }

  if (filter.targetId) {
    params.set("targetId", filter.targetId);
  }

  if (filter.targetType) {
    params.set("targetType", filter.targetType);
  }

  if (filter.to) {
    params.set("to", filter.to);
  }

  params.set("page", String(target));
  params.set("size", String(limit));

  return `/admin/audit?${params.toString()}`;
};

export const auditActorName = (row: AuditRecord) =>
  row.actorName ?? row.actorId ?? "System";

export const auditRowKey = (row: AuditRecord) => row.id;

export const auditTargetValue = (row: AuditRecord) =>
  row.targetId !== null && row.targetId !== ""
    ? `${formatStatus(row.targetType)} ${row.targetId}`
    : formatStatus(row.targetType);

export const auditColumns: readonly AuditTableColumn<AuditRecord>[] = [
  {
    id: "when",
    label: "When",
    value: (row) => formatDateTime(row.createdAt),
  },
  { id: "action", label: "Action", value: (row) => row.action },
  {
    id: "outcome",
    label: "Outcome",
    value: (row) => formatStatus(row.outcome),
  },
  { id: "actor", label: "Actor", value: auditActorName },
  { id: "target", label: "Target", value: auditTargetValue },
  {
    id: "reason",
    label: "Reason",
    value: (row) => row.reason ?? "No reason recorded",
  },
];

export const auditCell = (row: AuditRecord, columnId: string) => {
  switch (columnId) {
    case "when": {
      return {
        kind: "text",
        text: formatDateTime(row.createdAt),
      } satisfies AuditCell;
    }

    case "action": {
      return { kind: "code", text: row.action } satisfies AuditCell;
    }

    case "outcome": {
      return {
        kind: "status",
        label: formatStatus(row.outcome),
      } satisfies AuditCell;
    }

    case "actor": {
      return {
        kind: "actor",
        name: auditActorName(row),
        role:
          row.actorRole !== null && row.actorRole !== ""
            ? formatStatus(row.actorRole)
            : null,
      } satisfies AuditCell;
    }

    case "target": {
      return {
        kind: "target",
        targetId: row.targetId,
        typeLabel: formatStatus(row.targetType),
      } satisfies AuditCell;
    }

    case "reason": {
      const reason = row.reason ?? "";

      return reason === ""
        ? ({
            empty: true,
            kind: "reason",
            text: "No reason recorded",
          } satisfies AuditCell)
        : ({ empty: false, kind: "reason", text: reason } satisfies AuditCell);
    }

    default: {
      return { kind: "text", text: "" } satisfies AuditCell;
    }
  }
};

export const auditListView = (input: AuditListInput) => {
  const filter = auditFilterValues(input);

  const pageHref = (target: number) =>
    auditPageHref(filter, target, input.limit);

  const rows = input.audit.ok ? [...input.audit.value] : [];

  const view: AuditListView = {
    cell: auditCell,
    columns: auditColumns,
    filter,
    hasActiveFilters: hasAuditFilters(filter),
    nextHref: input.page < input.pageCount ? pageHref(input.page + 1) : null,
    outcomeOptions: auditOutcomeOptions,
    page: input.page,
    pageCount: input.pageCount,
    previousHref: input.page > 1 ? pageHref(input.page - 1) : null,
    resultLabel: matchCount(input.total, "audit record"),
    rows,
    targetTypeOptions: auditTargetTypeOptions(input.targetTypes),
  };

  return view;
};
