import { describe, expect, it } from "vite-plus/test";

import {
  auditCell,
  auditColumns,
  auditFilterValues,
  auditListView,
  auditOutcomeOptions,
  auditPageHref,
  auditTargetTypeOptions,
  hasAuditFilters,
  syncAuditFilterValues,
} from "@/lib/features/admin/audit-presentation";
import type {
  AuditListInput,
  AuditRecord,
} from "@/lib/features/admin/audit-presentation";
import { formatDateTime, formatStatus } from "@/lib/features/admin/format";

const recordOf: (overrides?: Partial<AuditRecord>) => AuditRecord = (
  overrides = {}
) => ({
  action: "term.restored",
  actorId: "user-1",
  actorName: "Admin User",
  actorRole: "admin",
  createdAt: "2026-12-20T04:54:52.000Z",
  id: "audit-1",
  outcome: "done",
  reason: null,
  targetId: "term-1",
  targetType: "academic_term",
  ...overrides,
});

const filterOf = (overrides = {}) => ({
  action: "",
  actorId: "",
  from: "",
  outcome: "",
  targetId: "",
  targetType: "",
  to: "",
  ...overrides,
});

const listInputOf: (overrides?: Partial<AuditListInput>) => AuditListInput = (
  overrides = {}
) => ({
  ...filterOf(),
  audit: { ok: true, value: [recordOf()] },
  limit: 20,
  page: 1,
  pageCount: 1,
  targetTypes: ["academic_term", "placement"],
  total: 1,
  ...overrides,
});

describe("the audit filter helpers", () => {
  it("copies the filter values and keeps the current object when nothing changed", () => {
    const values = auditFilterValues(
      filterOf({ outcome: "done", targetType: "placement" })
    );

    expect(values).toStrictEqual(
      filterOf({ outcome: "done", targetType: "placement" })
    );
    expect(
      syncAuditFilterValues(
        values,
        filterOf({ outcome: "done", targetType: "placement" })
      )
    ).toBe(values);

    const changed = syncAuditFilterValues(
      values,
      filterOf({ outcome: "failed", targetType: "placement" })
    );

    expect(changed).not.toBe(values);
    expect(changed.outcome).toBe("failed");
  });

  it("detects active filters on every audit field", () => {
    expect({
      action: hasAuditFilters(filterOf({ action: "term.restored" })),
      actorId: hasAuditFilters(filterOf({ actorId: "user-1" })),
      all: hasAuditFilters(filterOf()),
      from: hasAuditFilters(filterOf({ from: "2026-01-01" })),
      outcome: hasAuditFilters(filterOf({ outcome: "done" })),
      targetId: hasAuditFilters(filterOf({ targetId: "term-1" })),
      targetType: hasAuditFilters(filterOf({ targetType: "academic_term" })),
      to: hasAuditFilters(filterOf({ to: "2026-12-31" })),
    }).toStrictEqual({
      action: true,
      actorId: true,
      all: false,
      from: true,
      outcome: true,
      targetId: true,
      targetType: true,
      to: true,
    });
  });

  it("builds the outcome options and the formatted target type options", () => {
    expect(auditOutcomeOptions).toStrictEqual([
      { label: "All outcomes", value: "" },
      { label: "Done", value: "done" },
      { label: "Denied", value: "denied" },
      { label: "Failed", value: "failed" },
    ]);
    expect(
      auditTargetTypeOptions(["academic_term", "placement"])
    ).toStrictEqual([
      { label: "All types", value: "" },
      { label: "Academic term", value: "academic_term" },
      { label: "Placement", value: "placement" },
    ]);
  });
});

describe("the audit table", () => {
  it("defines the audit columns in order with formatted values", () => {
    const record = recordOf({ reason: "Restored after review" });

    expect(
      auditColumns.map((column) => ({
        id: column.id,
        label: column.label,
        value: column.value(record),
      }))
    ).toStrictEqual([
      { id: "when", label: "When", value: formatDateTime(record.createdAt) },
      { id: "action", label: "Action", value: "term.restored" },
      { id: "outcome", label: "Outcome", value: "Done" },
      { id: "actor", label: "Actor", value: "Admin User" },
      {
        id: "target",
        label: "Target",
        value: "Academic term term-1",
      },
      { id: "reason", label: "Reason", value: "Restored after review" },
    ]);
  });

  it("maps each audit cell to its display model", () => {
    const record = recordOf({ actorName: null, actorId: null, reason: "" });

    expect([
      auditCell(record, "when"),
      auditCell(record, "action"),
      auditCell(record, "outcome"),
      auditCell(record, "actor"),
      auditCell(record, "target"),
      auditCell(record, "reason"),
    ]).toStrictEqual([
      { kind: "text", text: formatDateTime(record.createdAt) },
      { kind: "code", text: "term.restored" },
      { kind: "status", label: formatStatus("done") },
      { kind: "actor", name: "System", role: formatStatus("admin") },
      { kind: "target", targetId: "term-1", typeLabel: "Academic term" },
      { empty: true, kind: "reason", text: "No reason recorded" },
    ]);
  });

  it("keeps the actor id and empty target id cases", () => {
    const record = recordOf({
      actorId: "user-9",
      actorName: null,
      actorRole: null,
      targetId: null,
    });

    expect(auditCell(record, "actor")).toStrictEqual({
      kind: "actor",
      name: "user-9",
      role: null,
    });
    expect(auditCell(record, "target")).toStrictEqual({
      kind: "target",
      targetId: null,
      typeLabel: "Academic term",
    });
    expect(auditCell(record, "reason")).toStrictEqual({
      empty: true,
      kind: "reason",
      text: "No reason recorded",
    });
  });
});

describe("the audit list view", () => {
  it("builds the page links in filter order", () => {
    const filter = filterOf({
      action: "term.restored",
      actorId: "user-1",
      from: "2026-01-01",
      outcome: "done",
      targetId: "term-1",
      targetType: "academic_term",
      to: "2026-12-31",
    });

    expect(auditPageHref(filter, 2, 20)).toBe(
      "/admin/audit?action=term.restored&actorId=user-1&from=2026-01-01&outcome=done&targetId=term-1&targetType=academic_term&to=2026-12-31&page=2&size=20"
    );
  });

  it("derives the rows, options, filters, labels, and pager links", () => {
    const view = auditListView(
      listInputOf({
        outcome: "done",
        page: 2,
        pageCount: 3,
        total: 41,
      })
    );

    expect({
      columns: view.columns.map((column) => column.id),
      hasActiveFilters: view.hasActiveFilters,
      nextHref: view.nextHref,
      outcomeOptions: view.outcomeOptions,
      page: view.page,
      pageCount: view.pageCount,
      previousHref: view.previousHref,
      resultLabel: view.resultLabel,
      rows: view.rows.map((row) => row.id),
      targetTypeOptions: view.targetTypeOptions,
    }).toStrictEqual({
      columns: ["when", "action", "outcome", "actor", "target", "reason"],
      hasActiveFilters: true,
      nextHref: "/admin/audit?outcome=done&page=3&size=20",
      outcomeOptions: [
        { label: "All outcomes", value: "" },
        { label: "Done", value: "done" },
        { label: "Denied", value: "denied" },
        { label: "Failed", value: "failed" },
      ],
      page: 2,
      pageCount: 3,
      previousHref: "/admin/audit?outcome=done&page=1&size=20",
      resultLabel: "41 audit records match.",
      rows: ["audit-1"],
      targetTypeOptions: [
        { label: "All types", value: "" },
        { label: "Academic term", value: "academic_term" },
        { label: "Placement", value: "placement" },
      ],
    });
  });

  it("hides pager links on the first single page and clears rows on failure", () => {
    const view = auditListView(
      listInputOf({
        audit: { message: "Audit trail did not load", ok: false },
        page: 1,
        pageCount: 1,
        total: 0,
      })
    );

    expect(view.previousHref).toBeNull();
    expect(view.nextHref).toBeNull();
    expect(view.rows).toStrictEqual([]);
    expect(view.resultLabel).toBe("0 audit records match.");
  });
});
