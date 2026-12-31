export const roleKeys = [
  "admin",
  "adviser",
  "auditor",
  "company_representative",
  "student",
] as const;

export type RoleKey = (typeof roleKeys)[number];

export const roleLabels: Record<RoleKey, string> = {
  admin: "Admin",
  adviser: "OJT Adviser",
  auditor: "Company Auditor",
  company_representative: "Company Representative",
  student: "Student",
};

export type WorkNavIcon =
  | "archive"
  | "book-open"
  | "bookmark"
  | "briefcase"
  | "briefcase-alt"
  | "building"
  | "calendar-range"
  | "clipboard-list"
  | "clock"
  | "compass"
  | "file-check"
  | "file-text"
  | "folder"
  | "folder-open"
  | "graduation-cap"
  | "help-circle"
  | "history"
  | "home"
  | "inbox"
  | "layers"
  | "layout-dashboard"
  | "layout-template"
  | "lock-keyhole"
  | "megaphone"
  | "notebook"
  | "shield-check"
  | "user-cog"
  | "user-plus"
  | "user-round"
  | "users";

export interface WorkPage {
  aliases?: readonly string[];
  exact?: boolean;
  href: string;
  icon?: WorkNavIcon;
  id?: string;
  label: string;
}

export interface WorkSection {
  aliases?: readonly string[];
  href: string;
  icon: WorkNavIcon;
  id: string;
  label: string;
  pages: readonly WorkPage[];
}

export interface WorkRouteIcon {
  href: string;
  icon: WorkNavIcon;
}

export interface WorkAccountLink {
  href: string;
  label: string;
}

export type WorkBreadcrumbKind = "admin" | "role" | "student";

export interface WorkRoleConfig {
  accountLinks: readonly WorkAccountLink[];
  accountPaths: { profile: string; security: string };
  breadcrumbKind: WorkBreadcrumbKind;
  graduated?: {
    hiddenAccountHrefs: readonly string[];
    visiblePageIds: readonly string[];
  };
  label: string;
  routeIcons?: readonly WorkRouteIcon[];
  sections: readonly WorkSection[];
}

const navPage = (
  href: string,
  label: string,
  options: Omit<WorkPage, "href" | "label"> = {}
) => ({ href, label, ...options });

const utilityLinks: readonly WorkAccountLink[] = [
  { href: "/privacy", label: "Privacy statement" },
  { href: "/terms-and-conditions", label: "Terms and conditions" },
];

const standardAccountLinks = (
  profile: string,
  security: string,
  extra: readonly WorkAccountLink[] = []
) => [
  { href: profile, label: "Profile" },
  { href: security, label: "Account security" },
  ...extra,
  ...utilityLinks,
];

export const roleConfig: Record<RoleKey, WorkRoleConfig> = {
  admin: {
    label: roleLabels.admin,
    breadcrumbKind: "admin",
    sections: [
      {
        href: "/admin",
        icon: "layout-dashboard",
        id: "home",
        label: "Home",
        pages: [
          navPage("/admin", "Home", { exact: true, icon: "layout-dashboard" }),
        ],
      },
      {
        href: "/admin/terms",
        icon: "book-open",
        id: "setup",
        label: "School setup",
        pages: [
          navPage("/admin/terms", "Terms", { icon: "calendar-range" }),
          navPage("/admin/sections", "Sections", { icon: "layers" }),
          navPage("/admin/section-courses", "Section courses", {
            icon: "graduation-cap",
          }),
          navPage("/admin/courses", "Courses", { icon: "book-open" }),
        ],
      },
      {
        href: "/admin/students",
        icon: "users",
        id: "people",
        label: "People",
        pages: [
          navPage("/admin/students", "Students", { icon: "users" }),
          navPage("/admin/staff", "Staff accounts", { icon: "user-cog" }),
          navPage("/admin/corrections", "Account corrections", {
            icon: "layout-dashboard",
          }),
        ],
      },
      {
        href: "/admin/companies",
        icon: "building",
        id: "companies",
        label: "Companies",
        pages: [
          navPage("/admin/companies", "Companies", { icon: "building" }),
          navPage("/admin/verification", "Verification assignments", {
            icon: "shield-check",
          }),
        ],
      },
      {
        href: "/admin/announcements",
        icon: "megaphone",
        id: "communication",
        label: "Communication",
        pages: [
          navPage("/admin/announcements", "Announcements", {
            icon: "megaphone",
          }),
        ],
      },
      {
        href: "/admin/audit",
        icon: "clipboard-list",
        id: "records",
        label: "Records",
        pages: [
          navPage("/admin/audit", "Audit trail", { icon: "history" }),
          navPage("/admin/system-health", "System Health", {
            icon: "shield-check",
          }),
          navPage("/admin/archive", "Archive", { icon: "archive" }),
        ],
      },
      {
        href: "/admin/settings/profile",
        icon: "user-round",
        id: "settings",
        label: "Settings",
        pages: [
          navPage("/admin/settings/profile", "Profile", {
            icon: "user-round",
          }),
          navPage("/admin/settings/security", "Account security", {
            icon: "lock-keyhole",
          }),
          navPage("/admin/settings/email", "Email configuration", {
            icon: "inbox",
          }),
        ],
      },
    ],
    accountPaths: {
      profile: "/admin/settings/profile",
      security: "/admin/settings/security",
    },
    accountLinks: standardAccountLinks(
      "/admin/settings/profile",
      "/admin/settings/security"
    ),
    routeIcons: [
      { href: "/admin/staff/invite", icon: "user-plus" },
      { href: "/admin/settings/profile", icon: "user-round" },
      { href: "/admin/settings/security", icon: "lock-keyhole" },
      { href: "/admin/archive", icon: "archive" },
    ],
  },
  adviser: {
    label: roleLabels.adviser,
    breadcrumbKind: "role",
    sections: [
      {
        href: "/adviser",
        icon: "layout-dashboard",
        id: "home",
        label: "Home",
        pages: [navPage("/adviser", "Home", { exact: true })],
      },
      {
        href: "/adviser/reviews",
        icon: "inbox",
        id: "reviews",
        label: "Reviews",
        pages: [
          navPage("/adviser/reviews", "Review queue"),
          navPage("/adviser/placements", "Students and folders"),
          navPage("/adviser/war", "Weekly report queue"),
        ],
      },
      {
        href: "/adviser/questions",
        icon: "graduation-cap",
        id: "students",
        label: "Students",
        pages: [navPage("/adviser/questions", "Student questions")],
      },
      {
        href: "/adviser/templates",
        icon: "book-open",
        id: "forms",
        label: "School forms",
        pages: [
          navPage("/adviser/templates", "School forms"),
          navPage("/adviser/announcements", "Announcements"),
        ],
      },
      {
        href: "/adviser/cohorts",
        icon: "clock",
        id: "hours",
        label: "Hours targets",
        pages: [navPage("/adviser/cohorts", "Cohort limits")],
      },
    ],
    accountPaths: {
      profile: "/adviser/profile",
      security: "/adviser/security",
    },
    accountLinks: standardAccountLinks("/adviser/profile", "/adviser/security"),
  },
  auditor: {
    label: roleLabels.auditor,
    breadcrumbKind: "role",
    sections: [
      {
        href: "/auditor",
        icon: "layout-dashboard",
        id: "home",
        label: "Home",
        pages: [navPage("/auditor", "Home", { exact: true })],
      },
      {
        href: "/auditor/queue",
        icon: "inbox",
        id: "reviews",
        label: "Reviews",
        pages: [
          navPage("/auditor/queue", "Review requests"),
          navPage("/auditor/corrections", "Account corrections"),
          navPage("/auditor/evidence", "Evidence renewals"),
          navPage("/auditor/postings", "Posting takedowns"),
          navPage("/auditor/companies", "Company directory"),
          navPage("/auditor/reports", "Company reports"),
        ],
      },
    ],
    accountPaths: {
      profile: "/auditor/profile",
      security: "/auditor/security",
    },
    accountLinks: standardAccountLinks("/auditor/profile", "/auditor/security"),
  },
  company_representative: {
    label: roleLabels.company_representative,
    breadcrumbKind: "role",
    sections: [
      {
        href: "/company-representative",
        icon: "layout-dashboard",
        id: "home",
        label: "Home",
        pages: [navPage("/company-representative", "Home", { exact: true })],
      },
      {
        href: "/company-representative/authority",
        icon: "building",
        id: "company",
        label: "Company",
        pages: [
          navPage("/company-representative/authority", "Company requests"),
          navPage(
            "/company-representative/registration",
            "Company registration"
          ),
          navPage("/company-representative/evidence", "Evidence renewals"),
        ],
      },
      {
        href: "/company-representative/postings",
        icon: "briefcase",
        id: "openings",
        label: "Openings",
        pages: [navPage("/company-representative/postings", "Openings")],
      },
      {
        href: "/company-representative/applications",
        icon: "file-text",
        id: "applications",
        label: "Applications",
        pages: [
          navPage("/company-representative/applications", "Applications"),
          navPage("/company-representative/inbox", "Inbox"),
        ],
      },
      {
        href: "/company-representative/placements",
        icon: "users",
        id: "hosted",
        label: "Hosted students",
        pages: [
          navPage("/company-representative/placements", "Hosted students"),
        ],
      },
    ],
    accountPaths: {
      profile: "/company-representative/profile",
      security: "/company-representative/security",
    },
    accountLinks: standardAccountLinks(
      "/company-representative/profile",
      "/company-representative/security"
    ),
  },
  student: {
    label: roleLabels.student,
    breadcrumbKind: "student",
    sections: [
      {
        href: "/student",
        icon: "layout-dashboard",
        id: "home",
        label: "Home",
        pages: [
          navPage("/student", "Home", {
            aliases: ["/student/schedule"],
            exact: true,
            icon: "home",
            id: "home",
          }),
        ],
      },
      {
        href: "/student/postings",
        icon: "briefcase",
        id: "internships",
        label: "Internships",
        pages: [
          navPage("/student/postings", "Explore internships", {
            aliases: ["/student/companies"],
            icon: "compass",
            id: "postings",
          }),
          navPage("/student/saved", "Saved", { icon: "bookmark", id: "saved" }),
          navPage("/student/applications", "My applications", {
            aliases: ["/student/offers"],
            icon: "briefcase",
            id: "applications",
          }),
          navPage("/student/external", "External internship", {
            icon: "folder-open",
            id: "external",
          }),
        ],
      },
      {
        href: "/student/placement",
        icon: "clipboard-list",
        id: "ojt",
        label: "My OJT",
        pages: [
          navPage("/student/placement", "My placement", {
            icon: "briefcase-alt",
            id: "placement",
          }),
          navPage("/student/requirements", "Requirements", {
            icon: "file-check",
            id: "requirements",
          }),
          navPage("/student/journal", "Daily journal", {
            icon: "notebook",
            id: "journal",
          }),
          navPage("/student/time-records", "Time records", {
            icon: "clock",
            id: "time-records",
          }),
          navPage("/student/war", "Weekly reports", {
            icon: "file-text",
            id: "war",
          }),
          navPage("/student/records", "OJT records", {
            icon: "folder",
            id: "records",
          }),
        ],
      },
      {
        href: "/student/templates",
        icon: "book-open",
        id: "resources",
        label: "Resources",
        pages: [
          navPage("/student/templates", "Forms and templates", {
            icon: "layout-template",
            id: "templates",
          }),
          navPage("/student/announcements", "Announcements", {
            icon: "megaphone",
            id: "announcements",
          }),
          navPage("/student/requests", "Help and requests", {
            aliases: ["/student/concerns"],
            icon: "help-circle",
            id: "requests",
          }),
        ],
      },
    ],
    accountPaths: {
      profile: "/student/profile",
      security: "/student/security",
    },
    accountLinks: [
      { href: "/student/profile", label: "My profile" },
      { href: "/student/documents", label: "Resume and documents" },
      { href: "/student/security", label: "Account security" },
      {
        href: "/student/notification-preferences",
        label: "Notification preferences",
      },
      ...utilityLinks,
    ],
    graduated: {
      hiddenAccountHrefs: [
        "/student/profile",
        "/student/notification-preferences",
      ],
      visiblePageIds: [
        "applications",
        "placement",
        "records",
        "journal",
        "time-records",
        "war",
        "requirements",
        "requests",
      ],
    },
  },
};

export const workSections: Record<RoleKey, readonly WorkSection[]> = {
  admin: roleConfig.admin.sections,
  adviser: roleConfig.adviser.sections,
  auditor: roleConfig.auditor.sections,
  company_representative: roleConfig.company_representative.sections,
  student: roleConfig.student.sections,
};

export const pageId = (item: WorkPage) => item.id ?? item.href;

const isWithin = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export interface NavigationOptions {
  graduated?: boolean;
}

export const navigationFor = (
  role: RoleKey,
  options: NavigationOptions = {}
) => {
  const config = roleConfig[role];

  const visible =
    options.graduated === true && config.graduated
      ? new Set(config.graduated.visiblePageIds)
      : null;

  if (visible === null) {
    return config.sections;
  }

  return config.sections.flatMap((section) => {
    const pages = section.pages.filter((item) => visible.has(pageId(item)));

    return pages.length === 0 ? [] : [{ ...section, pages }];
  });
};

const matchScore = (pathname: string, item: WorkPage) => {
  const aliases = item.aliases ?? [];

  if (item.exact === true) {
    return pathname === item.href ||
      aliases.some((alias) => isWithin(pathname, alias))
      ? item.href.length
      : -1;
  }

  const matched = [item.href, ...aliases].filter((prefix) =>
    isWithin(pathname, prefix)
  );

  return matched.length === 0
    ? -1
    : Math.max(...matched.map((prefix) => prefix.length));
};

export const activePage = (
  role: RoleKey,
  pathname: string,
  options: NavigationOptions = {}
) => {
  let best: { item: WorkPage; score: number } | null = null;

  for (const section of navigationFor(role, options)) {
    for (const item of section.pages) {
      const score = matchScore(pathname, item);

      if (score > (best?.score ?? -1)) {
        best = { item, score };
      }
    }
  }

  return best?.item ?? null;
};

export const accountPathsFor = (role: RoleKey) => roleConfig[role].accountPaths;

export const accountUtilities = (
  role: RoleKey,
  options: NavigationOptions = {}
) => {
  const links = roleConfig[role].accountLinks;
  const hidden = new Set(roleConfig[role].graduated?.hiddenAccountHrefs);

  return options.graduated === true
    ? links.filter((link) => !hidden.has(link.href))
    : links;
};

export const sectionOfPath = (role: RoleKey, pathname: string) => {
  const matches = workSections[role].flatMap((section) => {
    const candidates = [
      section.href,
      ...(section.aliases ?? []),
      ...section.pages.flatMap((item) => [item.href, ...(item.aliases ?? [])]),
    ];

    return candidates.flatMap((href) =>
      isWithin(pathname, href) ? [{ href, section }] : []
    );
  });

  const [best] = matches.toSorted(
    (left, right) => right.href.length - left.href.length
  );

  return best?.section ?? null;
};

export const sectionIdFor = (role: RoleKey, pathname: string) =>
  sectionOfPath(role, pathname)?.id ?? "home";

export const isCurrentPage = (pathname: string, href: string) =>
  pathname === href;
