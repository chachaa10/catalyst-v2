import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import BookUserIcon from "@hugeicons/core-free-icons/BookUserIcon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
import KeyRoundIcon from "@hugeicons/core-free-icons/KeyRoundIcon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import MailXIcon from "@hugeicons/core-free-icons/MailXIcon";
import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
import { describe, expect, it } from "vite-plus/test";

import { formatDateTime } from "@/lib/features/admin/format";
import type { AdminSetupFacts, AdminTermFact } from "@/lib/features/admin/home";
import {
  adminDashboardModel,
  failedNoticeCell,
  failedNoticeColumns,
  nextActionIcon,
  queueVisual,
} from "@/lib/features/admin/home-presentation";
import type { FailedNoticeRow } from "@/lib/features/admin/home-presentation";

const termOf: (state: string) => AdminTermFact = (state) => ({
  code: "2026-2027-1",
  endsAt: "2026-12-20T00:00:00.000Z",
  id: "term-1",
  name: "AY 2026-2027 First Semester",
  startsAt: "2026-08-01T00:00:00.000Z",
  state,
});

const factsOf: (overrides?: Partial<AdminSetupFacts>) => AdminSetupFacts = (
  overrides = {}
) => ({
  blockedCompanyManagers: 0,
  blockedCourses: 0,
  blockedPlacements: 0,
  blockedReviews: 0,
  blockedStaff: 0,
  rosterCount: 12,
  sectionCourses: 2,
  ...overrides,
});

const noticeOf: (overrides?: Partial<FailedNoticeRow>) => FailedNoticeRow = (
  overrides = {}
) => ({
  attempts: 2,
  createdAt: "2026-12-20T04:54:52.000Z",
  error: null,
  id: "notice-1",
  recipientEmail: "student@example.com",
  subject: "Placement notice",
  ...overrides,
});

describe("the admin dashboard model", () => {
  it("counts the done setup checks and shows the success icon when ready", () => {
    const model = adminDashboardModel({
      setupFacts: { ok: true, value: factsOf() },
      term: termOf("active"),
    });

    expect(model.action.state).toBe("ready");
    expect(model.checks.map((check) => check.state)).toStrictEqual([
      "done",
      "done",
      "done",
      "done",
    ]);
    expect(model.doneCount).toBe(4);
    expect(model.statusIcon).toBe(CheckmarkCircle02Icon);
  });

  it("shows no check and the warning icon when the setup read fails", () => {
    const model = adminDashboardModel({
      setupFacts: { message: "The setup status did not load.", ok: false },
      term: null,
    });

    expect(model.action.state).toBe("unavailable");
    expect(model.checks).toStrictEqual([]);
    expect(model.doneCount).toBe(0);
    expect(model.statusIcon).toBe(AlertCircleIcon);
  });

  it("maps the success and danger action tones to their icons", () => {
    expect(nextActionIcon("success")).toBe(CheckmarkCircle02Icon);
    expect(nextActionIcon("danger")).toBe(TriangleAlertIcon);
  });

  it("maps the remaining action tones to their icons", () => {
    expect(nextActionIcon("attention")).toBe(AlertCircleIcon);
    expect(nextActionIcon("warning")).toBe(AlertCircleIcon);
    expect(nextActionIcon("active")).toBe(Compass01Icon);
    expect(nextActionIcon("neutral")).toBe(Compass01Icon);
  });
});

describe("the admin queue visuals", () => {
  it("marks failed notices as muted when none failed and danger when one failed", () => {
    const empty = queueVisual("failed-notices", 0);
    const failed = queueVisual("failed-notices", 3);

    expect(empty.icon).toBe(MailXIcon);
    expect(empty.className).toBe("bg-muted text-muted-foreground");
    expect(failed.icon).toBe(MailXIcon);
    expect(failed.className).toBe("bg-state-danger-soft text-state-danger-ink");
  });

  it("maps the primary and alert queues to their visual tokens", () => {
    expect(queueVisual("programs", 4)).toStrictEqual({
      className: "bg-state-info-soft text-state-info-ink",
      icon: BookUserIcon,
    });
    expect(queueVisual("corrections", 2)).toStrictEqual({
      className: "bg-state-warning-soft text-state-warning-ink",
      icon: Clock01Icon,
    });
    expect(queueVisual("activations", 1)).toStrictEqual({
      className: "bg-state-info-soft text-state-info-ink",
      icon: Mail01Icon,
    });
    expect(queueVisual("alerts", 1)).toStrictEqual({
      className: "bg-state-danger-soft text-state-danger-ink",
      icon: TriangleAlertIcon,
    });
  });

  it("maps a known queue key and falls back for retired and unknown queues", () => {
    const overrides = queueVisual("open-overrides", 1);
    const retired = queueVisual("data-requests", 1);
    const unknown = queueVisual("unknown-queue", 1);

    expect(overrides.icon).toBe(KeyRoundIcon);
    expect(overrides.className).toBe(
      "bg-role-adviser-soft text-role-adviser-ink"
    );
    expect(retired).toStrictEqual({
      className: "bg-muted text-muted-foreground",
      icon: InboxIcon,
    });
    expect(unknown).toStrictEqual({
      className: "bg-muted text-muted-foreground",
      icon: InboxIcon,
    });
  });
});

describe("the failed notices table", () => {
  it("defines the failed notice columns in order", () => {
    expect(
      failedNoticeColumns.map((column) => ({
        id: column.id,
        label: column.label,
      }))
    ).toStrictEqual([
      { id: "subject", label: "Subject" },
      { id: "recipient", label: "Recipient" },
      { id: "attempts", label: "Attempts" },
      { id: "error", label: "Error" },
      { id: "created", label: "Created" },
      { id: "action", label: "Action" },
    ]);

    const action = failedNoticeColumns.find((column) => column.id === "action");

    expect(action?.fixed).toBeTruthy();
    expect(action?.sortable).toBeFalsy();
  });

  it("maps each failed notice column to its display value", () => {
    const notice = noticeOf({ attempts: 3, error: "Mailbox unavailable" });

    expect(
      failedNoticeColumns.map((column) => column.value(notice))
    ).toStrictEqual([
      "Placement notice",
      "student@example.com",
      3,
      "Mailbox unavailable",
      formatDateTime(notice.createdAt),
      "Placement notice",
    ]);
    expect(
      failedNoticeColumns
        .find((column) => column.id === "error")
        ?.value(noticeOf({ error: null }))
    ).toBe("No error recorded");
  });

  it("maps each failed notice cell to its display kind and text", () => {
    const notice = noticeOf({ attempts: 3, error: "Mailbox unavailable" });

    expect([
      failedNoticeCell(notice, "subject"),
      failedNoticeCell(notice, "recipient"),
      failedNoticeCell(notice, "attempts"),
      failedNoticeCell(notice, "error"),
      failedNoticeCell(notice, "created"),
      failedNoticeCell(notice, "action"),
      failedNoticeCell(notice, "unknown"),
    ]).toStrictEqual([
      { kind: "primary", text: "Placement notice" },
      { kind: "text", text: "student@example.com" },
      { kind: "numeric", text: "3" },
      { kind: "truncated", text: "Mailbox unavailable" },
      { kind: "text", text: formatDateTime(notice.createdAt) },
      { kind: "action" },
      { kind: "empty" },
    ]);
    expect(failedNoticeCell(noticeOf({ error: null }), "error")).toStrictEqual({
      kind: "truncated",
      text: "No error recorded",
    });
  });
});
