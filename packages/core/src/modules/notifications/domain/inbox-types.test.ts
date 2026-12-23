import {
  announcementConversationAvailability,
  announcementMatchesEnrollment,
  inboxParticipantRoleFor,
  placementRequestTypeLabel,
} from "@core/modules/notifications/domain/inbox-types";
import { describe, expect, it } from "vite-plus/test";

const enrollment = {
  programId: 10n,
  sectionId: 20n,
  termId: 30n,
  yearLevel: 3,
};

describe("Inbox rules", () => {
  it("classifies staff roles for thread participants", () => {
    expect(inboxParticipantRoleFor("adviser")).toBe("adviser");
    expect(inboxParticipantRoleFor("admin")).toBe("admin");
    expect(inboxParticipantRoleFor("auditor")).toBe("auditor");
    expect(inboxParticipantRoleFor("company_representative")).toBe(
      "company_representative"
    );
    expect(inboxParticipantRoleFor("unknown")).toBe("reviewer");
  });

  it("labels placement request types", () => {
    expect(placementRequestTypeLabel("cancellation")).toBe("Cancellation");
    expect(placementRequestTypeLabel("termination")).toBe("Termination");
    expect(placementRequestTypeLabel("transfer")).toBe("Transfer");
    expect(placementRequestTypeLabel("detail_correction")).toBe(
      "Detail correction"
    );
    expect(placementRequestTypeLabel("other")).toBe("Placement");
  });

  it("matches announcements against enrollment scope", () => {
    const base = {
      programId: null,
      scopeType: "system_wide",
      sectionId: null,
      termId: null,
      yearLevel: null,
    };

    expect([
      announcementMatchesEnrollment(base, enrollment),
      announcementMatchesEnrollment(
        { ...base, scopeType: "term", termId: 30n },
        enrollment
      ),
      announcementMatchesEnrollment(
        { ...base, scopeType: "term", termId: 31n },
        enrollment
      ),
      announcementMatchesEnrollment(
        { ...base, scopeType: "section", sectionId: 20n },
        enrollment
      ),
      announcementMatchesEnrollment(
        { ...base, scopeType: "section", sectionId: 21n },
        enrollment
      ),
      announcementMatchesEnrollment(
        {
          ...base,
          programId: 10n,
          scopeType: "year_level",
          termId: null,
          yearLevel: 3,
        },
        enrollment
      ),
      announcementMatchesEnrollment(
        {
          ...base,
          programId: 11n,
          scopeType: "program",
          termId: 30n,
        },
        enrollment
      ),
    ]).toStrictEqual([true, true, false, true, false, true, false]);
  });

  it("decides announcement availability for inbox and inquiry threads", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");

    expect([
      announcementConversationAvailability(
        {
          archivedAt: null,
          publishAt: new Date("2026-05-01T00:00:00.000Z"),
          status: "published",
        },
        { now }
      ),
      announcementConversationAvailability(
        {
          archivedAt: null,
          publishAt: new Date("2026-07-01T00:00:00.000Z"),
          status: "published",
        },
        { now }
      ),
      announcementConversationAvailability(
        {
          archivedAt: null,
          publishAt: new Date("2026-05-01T00:00:00.000Z"),
          status: "archived",
        },
        { now, purpose: "inquiry" }
      ),
      announcementConversationAvailability(
        {
          archivedAt: null,
          publishAt: new Date("2026-05-01T00:00:00.000Z"),
          status: "archived",
        },
        { now, purpose: "inbox" }
      ),
    ]).toStrictEqual([true, false, false, true]);
  });
});
