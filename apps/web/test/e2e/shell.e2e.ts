/**
 * The shell proves the six nav groups and one heading for every route in the
 * route map. A route that is missing from this file has no screen yet.
 */
import { test } from "@playwright/test";

import { fixtures } from "./fixtures";
import { expectHeading, expectNavGroups, expectShell } from "./journeys";

interface RouteCheck {
  heading: () => string;
  label: string;
  path: () => string;
}

const routes: RouteCheck[] = [
  { heading: () => "Home", label: "the home", path: () => "/admin" },
  {
    heading: () => "Terms",
    label: "the terms list",
    path: () => "/admin/terms",
  },
  {
    heading: () => "Create a term",
    label: "the term form",
    path: () => "/admin/terms/new",
  },
  {
    heading: () => fixtures().term.name,
    label: "one term",
    path: () => `/admin/terms/${fixtures().term.id}`,
  },
  {
    heading: () => "Sections",
    label: "the sections list",
    path: () => "/admin/sections",
  },
  {
    heading: () => "Create section",
    label: "the section form",
    path: () => "/admin/sections/new",
  },
  {
    heading: () => fixtures().section.code,
    label: "one section",
    path: () => `/admin/sections/${fixtures().section.id}`,
  },
  {
    heading: () => "Section courses",
    label: "the section courses list",
    path: () => "/admin/section-courses",
  },
  {
    heading: () => "Add section course",
    label: "the section course form",
    path: () => "/admin/section-courses/new",
  },
  {
    heading: () => "On-the-Job Training",
    label: "one section course",
    path: () => `/admin/section-courses/${fixtures().sectionCourse.id}`,
  },
  {
    heading: () => "Holidays",
    label: "the holidays list",
    path: () => "/admin/holidays",
  },
  {
    heading: () => "Courses",
    label: "the courses list",
    path: () => "/admin/courses",
  },
  {
    heading: () => "Students",
    label: "the students list",
    path: () => "/admin/students",
  },
  {
    heading: () => "Create a student",
    label: "the student form",
    path: () => "/admin/students/new",
  },
  {
    heading: () => "Import students",
    label: "the student import",
    path: () => "/admin/students/import",
  },
  {
    heading: () => fixtures().student.name,
    label: "one student",
    path: () => `/admin/students/${fixtures().student.profileId}`,
  },
  {
    heading: () => "Staff accounts",
    label: "the staff list",
    path: () => "/admin/staff",
  },
  {
    heading: () => "Invite a staff account",
    label: "the staff invitation",
    path: () => "/admin/staff/invite",
  },
  {
    heading: () => "Permission matrix",
    label: "the permission matrix",
    path: () => "/admin/permissions",
  },
  {
    heading: () => "Companies",
    label: "the companies list",
    path: () => "/admin/companies",
  },
  {
    heading: () => fixtures().company.name,
    label: "one company",
    path: () => `/admin/companies/${fixtures().company.id}`,
  },
  {
    heading: () => "Memberships",
    label: "the memberships list",
    path: () => "/admin/memberships",
  },
  {
    heading: () => "Verification cases",
    label: "the verification list",
    path: () => "/admin/verification",
  },
  {
    heading: () => fixtures().company.name,
    label: "one verification case",
    path: () => `/admin/verification/${fixtures().verificationCase.id}`,
  },
  {
    heading: () => "Placements",
    label: "the placements list",
    path: () => "/admin/placements",
  },
  {
    heading: () => `Placement ${fixtures().placement.studentCode}`,
    label: "one placement",
    path: () => `/admin/placements/${fixtures().placement.id}`,
  },
  {
    heading: () => "Audit trail",
    label: "the audit trail",
    path: () => "/admin/audit",
  },
  {
    heading: () => "Reports",
    label: "the reports hub",
    path: () => "/admin/reports",
  },
  {
    heading: () => "Placements",
    label: "one report",
    path: () => "/admin/reports/placements",
  },
  {
    heading: () => "Archive",
    label: "the archive",
    path: () => "/admin/archive",
  },
  {
    heading: () => "Data requests",
    label: "the data requests",
    path: () => "/admin/data-requests",
  },
  {
    heading: () => "Profile",
    label: "the profile settings",
    path: () => "/admin/settings/profile",
  },
  {
    heading: () => "Security",
    label: "the security settings",
    path: () => "/admin/settings/security",
  },
];

test("the sidebar holds the six nav groups and marks the current item", async ({
  page,
}) => {
  await page.goto("/admin");
  await expectShell(page);
  await expectNavGroups(page);
});

for (const { heading, label, path } of routes) {
  test(`${label} shows its heading`, async ({ page }) => {
    await page.goto(path());
    await expectNavGroups(page);
    await expectHeading(page, heading());
  });
}
