import { describe, expect, it } from "vite-plus/test";

import {
  adminAuditFilterDenied,
  adminAuditTargetTypes,
  isAdminAuditRowVisible,
  isAdminAuditTargetType,
  sanitizeAdminAuditMetadata,
  sanitizeAdminAuditReason,
} from "./admin-audit";
import type { AuditRow } from "./audit";

const rowOf = (overrides: Partial<AuditRow>) =>
  ({
    action: "term.restored",
    actorId: "1",
    actorName: "Ada Admin",
    actorRole: "admin",
    archivedAt: null,
    createdAt: new Date("2026-06-03T00:00:00.000Z"),
    id: "1",
    metadata: null,
    outcome: "done",
    reason: null,
    requestId: null,
    targetId: "synthetic",
    targetType: "academic_term",
    ...overrides,
  }) satisfies AuditRow;

describe("Admin audit visibility", () => {
  it("keeps administrative, security, configuration and delivery target types", () => {
    expect({
      hasAcademicTerm: adminAuditTargetTypes.includes("academic_term"),
      hasAccount: adminAuditTargetTypes.includes("account"),
      hasAnnouncement: adminAuditTargetTypes.includes("announcement"),
      hasAudit: adminAuditTargetTypes.includes("audit"),
      hasCompany: adminAuditTargetTypes.includes("company"),
      hasEnrollment: adminAuditTargetTypes.includes("enrollment"),
      hasProgram: adminAuditTargetTypes.includes("program"),
      hasSection: adminAuditTargetTypes.includes("section"),
      hasUser: adminAuditTargetTypes.includes("user"),
      hidesFile: !isAdminAuditTargetType("file"),
      hidesJournal: !isAdminAuditTargetType("daily_journal"),
      hidesMessage: !isAdminAuditTargetType("thread_message"),
    }).toStrictEqual({
      hasAcademicTerm: true,
      hasAccount: true,
      hasAnnouncement: true,
      hasAudit: true,
      hasCompany: true,
      hasEnrollment: true,
      hasProgram: true,
      hasSection: true,
      hasUser: true,
      hidesFile: true,
      hidesJournal: true,
      hidesMessage: true,
    });
  });

  it("hides private target types and private actions unless access was denied", () => {
    expect({
      deniedPlacement: isAdminAuditRowVisible(
        rowOf({
          outcome: "denied",
          reason: "no permission",
          targetType: "placement",
        })
      ),
      file: isAdminAuditRowVisible(rowOf({ targetType: "file" })),
      journal: isAdminAuditRowVisible(rowOf({ targetType: "daily_journal" })),
      message: isAdminAuditRowVisible(
        rowOf({ action: "inbox.message.send", targetType: "thread_message" })
      ),
      placementDone: isAdminAuditRowVisible(
        rowOf({ outcome: "done", targetType: "placement" })
      ),
      profile: isAdminAuditRowVisible(
        rowOf({ action: "profile.skills.update" })
      ),
    }).toStrictEqual({
      deniedPlacement: true,
      file: false,
      journal: false,
      message: false,
      placementDone: false,
      profile: false,
    });
  });

  it("denies explicit private filters", () => {
    expect([
      adminAuditFilterDenied({ targetType: "file" }),
      adminAuditFilterDenied({ action: "journal.create" }),
      adminAuditFilterDenied({ targetType: "privacy_request" }),
      adminAuditFilterDenied({
        action: "term.restored",
        targetType: "academic_term",
      }),
    ]).toStrictEqual([true, true, true, false]);
  });

  it("strips credentials and private metadata while keeping safe fields", () => {
    expect(
      sanitizeAdminAuditMetadata({
        decision: "approve",
        nested: { password: "secret", safe: "keep", token: "abc" },
        notes: "private interview notes",
        otp: "123456",
        status: "approved",
      })
    ).toStrictEqual({
      decision: "approve",
      nested: { safe: "keep" },
      status: "approved",
    });
  });

  it("strips private reasons from restricted access rows", () => {
    expect({
      allowed: sanitizeAdminAuditReason(
        rowOf({ reason: "Restored archived term", targetType: "academic_term" })
      ),
      credential: sanitizeAdminAuditReason(
        rowOf({ reason: "OTP 123456 issued to student", targetType: "user" })
      ),
      deniedSafe: sanitizeAdminAuditReason(
        rowOf({
          outcome: "denied",
          reason: "no permission",
          targetType: "placement",
        })
      ),
      privateRestricted: sanitizeAdminAuditReason(
        rowOf({
          outcome: "denied",
          reason: "Journal says the student is depressed",
          targetType: "daily_journal",
        })
      ),
    }).toStrictEqual({
      allowed: "Restored archived term",
      credential: null,
      deniedSafe: "no permission",
      privateRestricted: null,
    });
  });
});
