import type { AppBreadcrumb } from "#lib/shell/types.ts";

import {
  accountUtilities,
  roleConfig,
  roleLabels,
  sectionOfPath,
  workSections,
} from "./work-nav.ts";
import type { RoleKey } from "./work-nav.ts";

const isWithin = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const humanize = (value: string) => {
  const sentence = value.split(/[-_]+/u).filter(Boolean).join(" ");

  return sentence.length === 0
    ? value
    : `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}`;
};

const longestMatch = <Item extends { href: string }>(
  items: readonly Item[],
  pathname: string
) =>
  items
    .toSorted((left, right) => right.href.length - left.href.length)
    .find((item) => isWithin(pathname, item.href));

const adminOpaqueId = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
    value
  ) || /^[0-9a-z]{20,}$/iu.test(value);

const adminActionSegments = new Set(["import", "invite", "new"]);

const adminBreadcrumbs = (pathname: string) => {
  const crumbs: AppBreadcrumb[] = [{ href: "/admin", label: "Admin" }];
  const section = sectionOfPath("admin", pathname);

  if (section === null || section.href === "/admin") {
    return crumbs;
  }

  crumbs.push({ label: section.label });
  const page = longestMatch(section.pages, pathname);

  if (page === undefined) {
    return crumbs;
  }

  if (page.label !== section.label) {
    crumbs.push({ href: page.href, label: page.label });
  }

  const rest = pathname.slice(page.href.length).split("/").filter(Boolean);

  for (const segment of rest) {
    const label = decodeURIComponent(segment);

    if (adminOpaqueId(label) || adminActionSegments.has(label.toLowerCase())) {
      continue;
    }

    crumbs.push({ label });
  }

  return crumbs;
};

interface BreadcrumbRule {
  crumbs: readonly AppBreadcrumb[];
  segments: readonly string[];
}

const routeRule = (pattern: string, crumbs: readonly AppBreadcrumb[]) => ({
  crumbs,
  segments: pattern.split("/").filter(Boolean),
});

const studentSegmentLabels = {
  announcements: "Announcements",
  apply: "Apply",
  applications: "My applications",
  companies: "Companies",
  compare: "Compare offers",
  concerns: "Concern",
  credit: "Work credit",
  documents: "Resume and documents",
  external: "External internship",
  files: "File",
  holds: "Placement holds",
  inbox: "Inbox",
  journal: "Daily journal",
  ledger: "Apprentice Ledger",
  moa: "MOA terms",
  new: "New",
  "notification-preferences": "Notification preferences",
  notifications: "Notifications",
  offers: "Offers",
  onboarding: "Welcome",
  overtime: "Overtime letters",
  placement: "My placement",
  postings: "Explore internships",
  profile: "My profile",
  print: "Print",
  records: "OJT records",
  requests: "Help and requests",
  requirements: "Requirements",
  saved: "Saved",
  schedule: "Schedule",
  security: "Account security",
  time: "Time records",
  "time-records": "Time records",
  templates: "Forms and templates",
  war: "Weekly reports",
} satisfies Record<string, string>;

const labelFor = (labels: Record<string, string>, key: string) => labels[key];

const studentRouteRules: readonly BreadcrumbRule[] = [
  routeRule("schedule", [{ label: "Schedule" }]),
  routeRule("inbox", [{ label: "Inbox" }]),
  routeRule("inbox/*", [
    { href: "/student/inbox", label: "Inbox" },
    { label: "Details" },
  ]),
  routeRule("profile", [{ label: "My profile" }]),
  routeRule("requests", [{ label: "Help and requests" }]),
  routeRule("requests/new", [
    { href: "/student/requests", label: "Help and requests" },
    { label: "New" },
  ]),
  routeRule("requests/*", [
    { href: "/student/requests", label: "Help and requests" },
    { label: "Details" },
  ]),
  routeRule("concerns/*", [
    { href: "/student/requests", label: "Help and requests" },
    { label: "Details" },
  ]),
  routeRule("announcements", [{ label: "Announcements" }]),
  routeRule("announcements/*", [
    { href: "/student/announcements", label: "Announcements" },
    { label: "Details" },
  ]),
  routeRule("postings", [{ label: "Explore internships" }]),
  routeRule("postings/*", [
    { href: "/student/postings", label: "Explore internships" },
    { label: "Details" },
  ]),
  routeRule("postings/*/apply", [
    { href: "/student/postings", label: "Explore internships" },
    { label: "Apply" },
  ]),
  routeRule("companies/*", [
    { href: "/student/postings", label: "Explore internships" },
    { label: "Details" },
  ]),
  routeRule("saved", [{ label: "Saved" }]),
  routeRule("applications", [{ label: "My applications" }]),
  routeRule("applications/*", [
    { href: "/student/applications", label: "My applications" },
    { label: "Details" },
  ]),
  routeRule("offers/compare", [
    { href: "/student/applications", label: "My applications" },
    { label: "Compare offers" },
  ]),
  routeRule("offers/*", [
    { href: "/student/applications", label: "My applications" },
    { label: "Details" },
  ]),
  routeRule("external", [{ label: "External internship" }]),
  routeRule("external/new", [
    { href: "/student/external", label: "External internship" },
    { label: "New" },
  ]),
  routeRule("external/*", [
    { href: "/student/external", label: "External internship" },
    { label: "Details" },
  ]),
  routeRule("placement", [{ label: "My placement" }]),
  routeRule("requirements", [{ label: "Requirements" }]),
  routeRule("requirements/*", [
    { href: "/student/requirements", label: "Requirements" },
    { label: "Details" },
  ]),
  routeRule("journal", [{ label: "Daily journal" }]),
  routeRule("time-records", [{ label: "Time records" }]),
  routeRule("war", [{ label: "Weekly reports" }]),
  routeRule("war/*", [
    { href: "/student/war", label: "Weekly reports" },
    { label: "Details" },
  ]),
  routeRule("war/*/print", [
    { href: "/student/war", label: "Weekly reports" },
    { label: "Print" },
  ]),
  routeRule("records", [{ label: "OJT records" }]),
  routeRule("records/*", [
    { href: "/student/records", label: "OJT records" },
    { label: "Details" },
  ]),
  routeRule("records/*/credit", [
    { href: "/student/records", label: "OJT records" },
    { label: "Work credit" },
  ]),
  routeRule("records/*/holds", [
    { href: "/student/records", label: "OJT records" },
    { label: "Placement holds" },
  ]),
  routeRule("records/*/overtime", [
    { href: "/student/records", label: "OJT records" },
    { label: "Overtime letters" },
  ]),
  routeRule("records/*/ledger", [
    { href: "/student/records", label: "OJT records" },
    { label: "Apprentice Ledger" },
  ]),
  routeRule("records/*/ledger/print", [
    { href: "/student/records", label: "OJT records" },
    { label: "Apprentice Ledger" },
    { label: "Print" },
  ]),
  routeRule("records/*/moa", [
    { href: "/student/records", label: "OJT records" },
    { label: "MOA terms" },
  ]),
  routeRule("templates", [{ label: "Forms and templates" }]),
  routeRule("notifications", [{ label: "Notifications" }]),
  routeRule("onboarding", [{ label: "Welcome" }]),
  routeRule("security", [{ label: "Account security" }]),
  routeRule("documents", [{ label: "Resume and documents" }]),
  routeRule("notification-preferences", [
    { label: "Notification preferences" },
  ]),
  routeRule("files/*", [
    { href: "/student/files", label: "File" },
    { label: "Details" },
  ]),
];

const studentOpaque = (value: string) =>
  /^\d+$/u.test(value) ||
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
    value
  ) ||
  /^(?=.*[a-z])(?=.*\d)[0-9a-z]{8,}$/iu.test(value) ||
  /^[0-9a-z]{20,}$/iu.test(value);

const studentFallbackCrumbs = (segments: readonly string[]) => {
  const [first] = segments;

  if (first === undefined) {
    return [];
  }

  const firstLabel = labelFor(studentSegmentLabels, first) ?? humanize(first);

  if (segments.length === 1) {
    return [{ label: firstLabel }];
  }

  const crumbs: AppBreadcrumb[] = [
    { href: `/student/${first}`, label: firstLabel },
  ];

  const tail = segments.slice(1);

  for (const [index, segment] of tail.entries()) {
    if (index === tail.length - 1 && studentOpaque(segment)) {
      crumbs.push({ label: "Details" });
      continue;
    }

    crumbs.push({ label: humanize(segment) });
  }

  return crumbs;
};

const studentBreadcrumbs = (pathname: string) => {
  if (pathname === "/student" || pathname === "/student/") {
    return [{ label: "Home" }];
  }

  const segments = pathname
    .replace(/^\/student\/?/u, "")
    .split("/")
    .filter(Boolean);

  const rule = studentRouteRules.find(
    (candidate) =>
      candidate.segments.length === segments.length &&
      candidate.segments.every(
        (part, index) => part === "*" || part === segments[index]
      )
  );

  const crumbs: AppBreadcrumb[] = [
    { href: "/student", label: "Home" },
    ...(rule?.crumbs ?? studentFallbackCrumbs(segments)),
  ];

  const seen = new Set<string>();

  return crumbs.filter((crumb) => {
    const key = crumb.label;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);

    return true;
  });
};

const genericRoleBreadcrumbs = (role: RoleKey, pathname: string) => {
  const trail: AppBreadcrumb[] = [{ label: roleLabels[role] }];
  const utility = longestMatch(accountUtilities(role), pathname);

  if (utility) {
    trail.push({ label: utility.label });

    return trail;
  }

  const section = sectionOfPath(role, pathname);
  const sections = workSections[role];

  const page = longestMatch(
    sections
      .flatMap((item) => item.pages)
      .filter((item) => item.exact !== true || pathname === item.href),
    pathname
  );

  if (
    section &&
    section.id !== "home" &&
    (!page || page.label !== section.label)
  ) {
    trail.push({ label: section.label });
  }

  if (page && page.label !== roleLabels[role]) {
    const last = trail.at(-1);

    if (last?.label !== page.label) {
      trail.push({ label: page.label });
    }
  }

  if (trail.length === 1) {
    const segment = pathname.split("/").findLast((part) => part.length > 0);

    if (segment !== undefined && segment.length > 0) {
      trail.push({ label: humanize(segment) });
    }
  }

  return trail;
};

export const roleBreadcrumbs = (role: RoleKey, pathname: string) => {
  const kind = roleConfig[role].breadcrumbKind;

  if (kind === "admin") {
    return adminBreadcrumbs(pathname);
  }

  if (kind === "student") {
    return studentBreadcrumbs(pathname);
  }

  return genericRoleBreadcrumbs(role, pathname);
};
