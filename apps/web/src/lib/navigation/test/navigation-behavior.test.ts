import { describe, expect, it } from "vite-plus/test";

import { roleBreadcrumbs } from "@/lib/navigation/role-breadcrumbs";
import {
  accountUtilities,
  activePage,
  navigationFor,
  sectionOfPath,
} from "@/lib/navigation/work-nav";
import type { RoleKey } from "@/lib/navigation/work-nav";
import { pageIconFor, workNavIcons } from "@/lib/navigation/work-nav-icons";

const labelsFor = (role: RoleKey, pathname: string) =>
  roleBreadcrumbs(role, pathname).map((crumb) => crumb.label);

describe("active navigation matching", () => {
  it("matches the Admin home only on its exact path", () => {
    expect([
      activePage("admin", "/admin")?.href,
      activePage("admin", "/admin/terms")?.href,
      activePage("admin", "/admin/settings/profile")?.href,
    ]).toStrictEqual(["/admin", "/admin/terms", "/admin/settings/profile"]);
  });

  it("matches Student aliases to their page and section", () => {
    expect({
      active: [
        activePage("student", "/student/schedule")?.id,
        activePage("student", "/student/companies/acme")?.id,
        activePage("student", "/student/offers/compare")?.id,
        activePage("student", "/student/concerns/123")?.id,
        activePage("student", "/student/profile"),
      ],
      sections: [
        sectionOfPath("student", "/student/offers/compare")?.id,
        sectionOfPath("student", "/student/concerns/123")?.id,
      ],
    }).toStrictEqual({
      active: ["home", "postings", "applications", "requests", null],
      sections: ["internships", "resources"],
    });
  });

  it("matches role home pages only on their exact path", () => {
    expect([
      activePage("adviser", "/adviser")?.href,
      activePage("adviser", "/adviser/reviews")?.href,
      activePage("company_representative", "/company-representative")?.href,
      activePage("company_representative", "/company-representative/postings")
        ?.href,
      activePage("auditor", "/auditor")?.href,
    ]).toStrictEqual([
      "/adviser",
      "/adviser/reviews",
      "/company-representative",
      "/company-representative/postings",
      "/auditor",
    ]);
  });
});

describe("graduated Student navigation", () => {
  it("keeps only the approved destinations", () => {
    expect(
      navigationFor("student", { graduated: true }).map((section) => ({
        id: section.id,
        pages: section.pages.map((item) => item.id),
      }))
    ).toStrictEqual([
      { id: "internships", pages: ["applications"] },
      {
        id: "ojt",
        pages: [
          "placement",
          "requirements",
          "journal",
          "time-records",
          "war",
          "records",
        ],
      },
      { id: "resources", pages: ["requests"] },
    ]);
  });

  it("hides the profile and notification preferences account links", () => {
    expect(accountUtilities("student").map((item) => item.href)).toContain(
      "/student/profile"
    );
    expect(
      accountUtilities("student", { graduated: true }).map((item) => item.href)
    ).toStrictEqual([
      "/student/documents",
      "/student/security",
      "/privacy",
      "/terms-and-conditions",
    ]);
  });
});

describe("shared breadcrumbs", () => {
  it("keeps the Admin breadcrumb strategy", () => {
    expect(
      [
        "/admin",
        "/admin/terms",
        "/admin/settings/profile",
        "/admin/staff/invite",
        "/admin/archive",
        "/admin/students/BSIS3A",
      ].map((pathname) => labelsFor("admin", pathname))
    ).toStrictEqual([
      ["Admin"],
      ["Admin", "School setup", "Terms"],
      ["Admin", "Settings", "Profile"],
      ["Admin", "People", "Staff accounts"],
      ["Admin", "Records", "Archive"],
      ["Admin", "People", "Students", "BSIS3A"],
    ]);
  });

  it("keeps the Student route rules", () => {
    expect(
      [
        "/student",
        "/student/offers/compare",
        "/student/records/abc/ledger/print",
        "/student/postings/123/apply",
        "/student/concerns/123",
        "/student/war/3/print",
        "/student/xyz",
      ].map((pathname) => labelsFor("student", pathname))
    ).toStrictEqual([
      ["Home"],
      ["Home", "My applications", "Compare offers"],
      ["Home", "OJT records", "Apprentice Ledger", "Print"],
      ["Home", "Explore internships", "Apply"],
      ["Home", "Help and requests", "Details"],
      ["Home", "Weekly reports", "Print"],
      ["Home", "Xyz"],
    ]);
  });

  it("keeps the role breadcrumb strategy", () => {
    expect([
      labelsFor("adviser", "/adviser/placements/sample-record"),
      labelsFor(
        "company_representative",
        "/company-representative/applications/sample-record"
      ),
      labelsFor("auditor", "/auditor/registration"),
      labelsFor("adviser", "/adviser/profile"),
    ]).toStrictEqual([
      ["OJT Adviser", "Reviews", "Students and folders"],
      ["Company Representative", "Applications"],
      ["Company Auditor", "Registration"],
      ["OJT Adviser", "Profile"],
    ]);
  });
});

describe("role icon lookup", () => {
  it("resolves Admin page and route icons with a dashboard fallback", () => {
    expect([
      pageIconFor("admin", "/admin/students"),
      pageIconFor("admin", "/admin/archive"),
      pageIconFor("admin", "/admin/staff/invite"),
      pageIconFor("admin", "/admin/unknown"),
    ]).toStrictEqual([
      workNavIcons.users,
      workNavIcons.archive,
      workNavIcons["user-plus"],
      workNavIcons["layout-dashboard"],
    ]);
  });

  it("resolves Student page icons and role section icons", () => {
    expect([
      pageIconFor("student", "/student/postings"),
      pageIconFor("adviser", "/adviser/placements"),
    ]).toStrictEqual([workNavIcons.compass, workNavIcons.inbox]);
  });
});
