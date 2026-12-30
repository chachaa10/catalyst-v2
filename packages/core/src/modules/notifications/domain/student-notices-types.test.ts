import {
  studentNoticeCategoryForType,
  studentNoticeRecordPath,
} from "@core/modules/notifications/domain/student-notices-types";
import { describe, expect, it } from "vite-plus/test";

describe("student notice categories", () => {
  it("maps verification and external placement types to the right categories", () => {
    expect({
      application: studentNoticeCategoryForType("application"),
      companyVerification: studentNoticeCategoryForType("company_verification"),
      externalPlacement: studentNoticeCategoryForType("external_placement"),
      postingReview: studentNoticeCategoryForType("posting_review"),
      unknown: studentNoticeCategoryForType("unmapped_type"),
    }).toStrictEqual({
      application: "applications",
      companyVerification: "applications",
      externalPlacement: "external-internship",
      postingReview: "applications",
      unknown: "support",
    });
  });

  it("has no destination for retired privacy requests", () => {
    expect(
      studentNoticeRecordPath("privacy_request", "sample-slug")
    ).toBeNull();
  });
});
