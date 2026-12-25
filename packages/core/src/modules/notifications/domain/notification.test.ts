import {
  canRetryNotice,
  noticeContentOf,
  notificationStatusForJob,
  notificationTypeForTemplate,
  selectNoticePage,
} from "@core/modules/notifications/domain/notification";
import type { NotificationRow } from "@core/modules/notifications/domain/notification";
import { describe, expect, it } from "vite-plus/test";

const rowFor = (input: { id: string; status: NotificationRow["status"] }) =>
  ({
    attempts: 0,
    body: "Body",
    createdAt: "2026-06-01T00:00:00.000Z",
    error: null,
    id: input.id,
    readAt: null,
    recipientEmail: "student@test.local",
    relatedId: null,
    relatedType: null,
    sentAt: null,
    status: input.status,
    subject: "Subject",
    template: "student_offer_expired",
    userId: "7",
  }) satisfies NotificationRow;

describe("Notification rules", () => {
  it("maps notice templates to notification types and falls back to new_message", () => {
    expect({
      adminAssigned: notificationTypeForTemplate("admin_verification_assigned"),
      adminCompanySubmission: notificationTypeForTemplate(
        "admin_company_submission"
      ),
      adminRelease: notificationTypeForTemplate("admin_verification_release"),
      adminReminder: notificationTypeForTemplate("admin_verification_reminder"),
      representativeDecision: notificationTypeForTemplate(
        "representative_verification_decision"
      ),
      studentDecision: notificationTypeForTemplate(
        "student_verification_decision"
      ),
      studentResubmission: notificationTypeForTemplate(
        "student_verification_resubmission"
      ),
      studentVacancy: notificationTypeForTemplate("student_vacancy_notice"),
      studentWarReturned: notificationTypeForTemplate("student_war_returned"),
      unknown: notificationTypeForTemplate("unknown_template"),
    }).toStrictEqual({
      adminAssigned: "company_verification",
      adminCompanySubmission: "company_verification",
      adminRelease: "company_verification",
      adminReminder: "company_verification",
      representativeDecision: "company_verification",
      studentDecision: "company_verification",
      studentResubmission: "company_verification",
      studentVacancy: "application",
      studentWarReturned: "weekly_report_review",
      unknown: "new_message",
    });
  });

  it("renders decision, resubmission and vacancy notice content", () => {
    expect(
      noticeContentOf({
        template: "student_verification_decision",
        variables: { body: "Approved for recruitment.", title: "Registration" },
      })
    ).toStrictEqual({
      body: "Approved for recruitment.",
      notificationType: "company_verification",
      title: "Verification decision: Registration",
    });

    expect(
      noticeContentOf({
        template: "student_verification_resubmission",
        variables: {
          body: "The applicant corrected the request.",
          title: "REG-1",
        },
      })
    ).toStrictEqual({
      body: "The applicant corrected the request.",
      notificationType: "company_verification",
      title: "Verification request resubmitted: REG-1",
    });

    expect(
      noticeContentOf({
        template: "student_vacancy_notice",
        variables: {
          body: "The company has a vacancy. Open Catalyst to review your application.",
          title: "Company vacancy notice",
        },
      })
    ).toStrictEqual({
      body: "The company has a vacancy. Open Catalyst to review your application.",
      notificationType: "application",
      title: "Company vacancy notice",
    });
  });

  it("renders notice content and type from one domain rule", () => {
    expect(
      noticeContentOf({
        template: "student_offer_expired",
        variables: {},
      })
    ).toStrictEqual({
      body: "Your offer passed its answer deadline. Open Catalyst to read the application state.",
      notificationType: "offer",
      title: "Your offer expired",
    });
  });

  it("maps delivery job states to notification statuses", () => {
    expect(notificationStatusForJob("completed")).toBe("sent");
    expect(notificationStatusForJob("failed")).toBe("failed");
    expect(notificationStatusForJob("pending")).toBe("queued");
    expect(notificationStatusForJob("retry")).toBe("queued");
    expect(notificationStatusForJob("processing")).toBe("queued");
  });

  it("only retries a failed notice", () => {
    expect(canRetryNotice("failed")).toBeTruthy();
    expect(canRetryNotice("queued")).toBeFalsy();
    expect(canRetryNotice("sent")).toBeFalsy();
  });

  it("filters and bounds a notice page", () => {
    const rows = [
      rowFor({ id: "a", status: "queued" }),
      rowFor({ id: "b", status: "failed" }),
      rowFor({ id: "c", status: "queued" }),
    ];

    expect(
      selectNoticePage(rows, { limit: 1 }).map((row) => row.id)
    ).toStrictEqual(["a"]);
    expect(
      selectNoticePage(rows, { status: "failed" }).map((row) => row.id)
    ).toStrictEqual(["b"]);
    expect(selectNoticePage(rows, { limit: 0 })).toHaveLength(1);
  });
});
