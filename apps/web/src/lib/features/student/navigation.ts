import Bookmark01Icon from "@hugeicons/core-free-icons/Bookmark01Icon";
import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
import Briefcase02Icon from "@hugeicons/core-free-icons/Briefcase02Icon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import Compass01Icon from "@hugeicons/core-free-icons/Compass01Icon";
import File02Icon from "@hugeicons/core-free-icons/File02Icon";
import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
import Folder01Icon from "@hugeicons/core-free-icons/Folder01Icon";
import FolderOpenIcon from "@hugeicons/core-free-icons/FolderOpenIcon";
import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
import Home01Icon from "@hugeicons/core-free-icons/Home01Icon";
import LayoutTemplateIcon from "@hugeicons/core-free-icons/LayoutTemplateIcon";
import Megaphone01Icon from "@hugeicons/core-free-icons/Megaphone01Icon";
import Notebook01Icon from "@hugeicons/core-free-icons/Notebook01Icon";
import type { IconSvgElement } from "@hugeicons/svelte";

export interface StudentNavItem {
  exact: boolean;
  extraPrefixes: readonly string[];
  href: string;
  icon: IconSvgElement;
  id: string;
  label: string;
}

export interface StudentNavGroup {
  items: readonly StudentNavItem[];
  label: string | null;
}

const item = (
  id: string,
  href: string,
  label: string,
  icon: IconSvgElement,
  options: { exact?: boolean; extraPrefixes?: readonly string[] } = {}
) => ({
  exact: options.exact ?? false,
  extraPrefixes: options.extraPrefixes ?? [],
  href,
  icon,
  id,
  label,
});

export const studentNav: readonly StudentNavGroup[] = [
  {
    items: [
      item("home", "/student", "Home", Home01Icon, {
        exact: true,
        extraPrefixes: ["/student/schedule"],
      }),
    ],
    label: null,
  },
  {
    items: [
      item(
        "postings",
        "/student/postings",
        "Explore internships",
        Compass01Icon,
        {
          extraPrefixes: ["/student/companies"],
        }
      ),
      item("saved", "/student/saved", "Saved", Bookmark01Icon),
      item(
        "applications",
        "/student/applications",
        "My applications",
        Briefcase01Icon,
        {
          extraPrefixes: ["/student/offers"],
        }
      ),
      item(
        "external",
        "/student/external",
        "External internship",
        FolderOpenIcon
      ),
    ],
    label: "Internships",
  },
  {
    items: [
      item("placement", "/student/placement", "My placement", Briefcase02Icon),
      item(
        "requirements",
        "/student/requirements",
        "Requirements",
        FileCheckIcon
      ),
      item("journal", "/student/journal", "Daily journal", Notebook01Icon),
      item(
        "time-records",
        "/student/time-records",
        "Time records",
        Clock01Icon
      ),
      item("war", "/student/war", "Weekly reports", File02Icon),
      item("records", "/student/records", "OJT records", Folder01Icon),
    ],
    label: "My OJT",
  },
  {
    items: [
      item(
        "templates",
        "/student/templates",
        "Forms and templates",
        LayoutTemplateIcon
      ),
      item(
        "announcements",
        "/student/announcements",
        "Announcements",
        Megaphone01Icon
      ),
      item(
        "requests",
        "/student/requests",
        "Help and requests",
        HelpCircleIcon,
        {
          extraPrefixes: ["/student/concerns"],
        }
      ),
    ],
    label: "Resources",
  },
];

export const studentAccountLinks = [
  { href: "/student/profile", label: "My profile" },
  { href: "/student/documents", label: "Résumé and documents" },
  { href: "/student/security", label: "Account security" },
  {
    href: "/student/notification-preferences",
    label: "Notification preferences",
  },
  { href: "/student/data-requests", label: "Data privacy requests" },
  { href: "/privacy", label: "Privacy statement" },
  { href: "/terms-and-conditions", label: "Terms and conditions" },
] as const;

const within = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

const matchLen = (pathname: string, navItem: StudentNavItem) => {
  if (navItem.exact) {
    return pathname === navItem.href ||
      navItem.extraPrefixes.some((prefix) => within(pathname, prefix))
      ? navItem.href.length
      : -1;
  }

  const prefixes = [navItem.href, ...navItem.extraPrefixes];
  const matched = prefixes.filter((prefix) => within(pathname, prefix));

  if (matched.length === 0) {
    return -1;
  }

  const [longest] = matched.toSorted(
    (left, right) => right.length - left.length
  );

  return longest === undefined ? -1 : longest.length;
};

export const activeStudentNav = (pathname: string) => {
  let best: { item: StudentNavItem; length: number } | null = null;

  for (const group of studentNav) {
    for (const entry of group.items) {
      const length = matchLen(pathname, entry);

      if (length > (best?.length ?? -1)) {
        best = { item: entry, length };
      }
    }
  }

  return best === null ? null : best.item;
};

const segmentLabels = {
  announcements: "Announcements",
  apply: "Apply",
  applications: "My applications",
  companies: "Companies",
  compare: "Compare offers",
  concerns: "Concern",
  credit: "Work credit",
  data: "Data privacy requests",
  "data-requests": "Data privacy requests",
  documents: "Résumé and documents",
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

export interface StudentCrumb {
  href?: string;
  label: string;
}

interface StudentRouteRule {
  crumbs: readonly StudentCrumb[];
  segments: readonly string[];
}

const routeRule = (pattern: string, crumbs: readonly StudentCrumb[]) => ({
  crumbs,
  segments: pattern.split("/").filter(Boolean),
});

const studentRouteRules: readonly StudentRouteRule[] = [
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
  routeRule("documents", [{ label: "Résumé and documents" }]),
  routeRule("notification-preferences", [
    { label: "Notification preferences" },
  ]),
  routeRule("data-requests", [{ label: "Data privacy requests" }]),
  routeRule("files/*", [
    { href: "/student/files", label: "File" },
    { label: "Details" },
  ]),
];

const isOpaque = (value: string) =>
  /^\d+$/u.test(value) ||
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
    value
  ) ||
  /^(?=.*[a-z])(?=.*\d)[0-9a-z]{8,}$/iu.test(value) ||
  /^[0-9a-z]{20,}$/iu.test(value);

const humanizeSegment = (value: string) => {
  const sentence = value.split(/[-_]+/u).filter(Boolean).join(" ");

  return sentence.length === 0
    ? value
    : `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}`;
};

const matchRoute = (segments: readonly string[]) =>
  studentRouteRules.find(
    (rule) =>
      rule.segments.length === segments.length &&
      rule.segments.every(
        (part, index) => part === "*" || part === segments[index]
      )
  );

const fallbackCrumbs = (segments: readonly string[]) => {
  const [first] = segments;

  if (first === undefined) {
    return [];
  }

  const firstLabel = labelFor(segmentLabels, first) ?? humanizeSegment(first);

  if (segments.length === 1) {
    return [{ label: firstLabel }];
  }

  const crumbs: StudentCrumb[] = [
    { href: `/student/${first}`, label: firstLabel },
  ];

  const tail = segments.slice(1);

  for (const [index, segment] of tail.entries()) {
    if (index === tail.length - 1 && isOpaque(segment)) {
      crumbs.push({ label: "Details" });
      continue;
    }

    crumbs.push({ label: humanizeSegment(segment) });
  }

  return crumbs;
};

export const studentBreadcrumbs = (pathname: string) => {
  if (pathname === "/student" || pathname === "/student/") {
    return [{ label: "Home" }];
  }

  const segments = pathname
    .replace(/^\/student\/?/u, "")
    .split("/")
    .filter(Boolean);

  const rule = matchRoute(segments);

  const crumbs: StudentCrumb[] = [
    { href: "/student", label: "Home" },
    ...(rule?.crumbs ?? fallbackCrumbs(segments)),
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

export const studentNavigation = (graduated: boolean) => ({
  navigation: graduated
    ? studentNav
        .values()
        .map((group) => ({
          ...group,
          items: group.items.filter((entry) =>
            [
              "applications",
              "placement",
              "records",
              "journal",
              "time-records",
              "war",
              "requirements",
              "requests",
            ].includes(entry.id)
          ),
        }))
        .filter((group) => group.items.length > 0)
        .toArray()
    : studentNav,
  accountLinks: graduated
    ? studentAccountLinks.filter(
        (link) =>
          link.href !== "/student/profile" &&
          link.href !== "/student/notification-preferences"
      )
    : studentAccountLinks,
});
