/**
 * The work navigation for the five roles. Ticket #42, parent spec #29.
 *
 * Each role reads at most five work destinations. A destination opens the
 * first page of its section. The other pages of the section stay inside the
 * section bar, so an old link still opens its page.
 *
 * Account and privacy utilities sit in `accountUtilities`. They stay out of
 * the work destinations, and every role can find them.
 */
export const roleKeys = [
  "admin",
  "adviser",
  "auditor",
  "employer",
  "student",
] as const;

export type RoleKey = (typeof roleKeys)[number];

/** The label the shell shows for one role. */
export const roleLabels: Record<RoleKey, string> = {
  admin: "Admin",
  adviser: "OJT Adviser",
  auditor: "Company Auditor",
  employer: "Employer",
  student: "Student",
};

/** The icon names the shell draws. The model holds no component. */
export type WorkNavIcon =
  | "book-open"
  | "briefcase"
  | "building"
  | "clipboard-list"
  | "clock"
  | "file-text"
  | "graduation-cap"
  | "inbox"
  | "layout-dashboard"
  | "users";

export interface WorkPage {
  href: string;
  label: string;
}

export interface WorkSection {
  /** Paths that belong to the section but have no page of their own. */
  extraPrefixes?: readonly string[];
  /** The page the work destination opens. It is one of `pages`. */
  href: string;
  icon: WorkNavIcon;
  /** The section name. The admin group CSS reads this value. */
  id: string;
  label: string;
  /** The pages of the section. The section bar lists them in this order. */
  pages: readonly WorkPage[];
}

const page = (href: string, label: string): WorkPage => ({ href, label });

export const workSections: Record<RoleKey, readonly WorkSection[]> = {
  admin: [
    {
      href: "/admin",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/admin", "Home")],
    },
    {
      href: "/admin/terms",
      icon: "book-open",
      id: "setup",
      label: "School setup",
      pages: [
        page("/admin/terms", "Terms"),
        page("/admin/sections", "Sections"),
        page("/admin/section-courses", "Section courses"),
        page("/admin/holidays", "Holidays"),
        page("/admin/courses", "Courses"),
      ],
    },
    {
      // The Settings screens belong to the account menu. They still mark this
      // section, so one destination stays current on every admin page.
      extraPrefixes: ["/admin/settings"],
      href: "/admin/students",
      icon: "users",
      id: "people",
      label: "People",
      pages: [
        page("/admin/students", "Students"),
        page("/admin/staff", "Staff accounts"),
        page("/admin/permissions", "Permission matrix"),
      ],
    },
    {
      href: "/admin/companies",
      icon: "building",
      id: "companies",
      label: "Companies",
      pages: [
        page("/admin/companies", "Companies"),
        page("/admin/memberships", "Memberships"),
        page("/admin/verification", "Verification cases"),
      ],
    },
    {
      href: "/admin/placements",
      icon: "clipboard-list",
      id: "records",
      label: "Records",
      pages: [
        page("/admin/placements", "Placements"),
        page("/admin/audit", "Audit trail"),
        page("/admin/reports", "Reports"),
        page("/admin/archive", "Archive"),
        page("/admin/data-requests", "Data requests"),
      ],
    },
  ],
  adviser: [
    {
      href: "/adviser",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/adviser", "Home")],
    },
    {
      href: "/adviser/reviews",
      icon: "inbox",
      id: "reviews",
      label: "Reviews",
      pages: [
        page("/adviser/reviews", "Review queue"),
        page("/adviser/placements", "Students and folders"),
        page("/adviser/war", "Weekly report queue"),
      ],
    },
    {
      href: "/adviser/sections",
      icon: "graduation-cap",
      id: "students",
      label: "Students",
      pages: [page("/adviser/sections", "Section courses")],
    },
    {
      href: "/adviser/templates",
      icon: "book-open",
      id: "forms",
      label: "School forms",
      pages: [
        page("/adviser/templates", "School forms"),
        page("/adviser/announcements", "Announcements"),
      ],
    },
    {
      href: "/adviser/programs",
      icon: "clock",
      id: "hours",
      label: "Hours targets",
      pages: [page("/adviser/programs", "Program hours target")],
    },
  ],
  auditor: [
    {
      href: "/auditor",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/auditor", "Home")],
    },
    {
      href: "/auditor/queue",
      icon: "inbox",
      id: "reviews",
      label: "Reviews",
      pages: [page("/auditor/queue", "Review requests")],
    },
  ],
  employer: [
    {
      href: "/employer",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/employer", "Home")],
    },
    {
      href: "/employer/company",
      icon: "building",
      id: "company",
      label: "Company",
      pages: [page("/employer/company", "Company record")],
    },
    {
      href: "/employer/postings",
      icon: "briefcase",
      id: "openings",
      label: "Openings",
      pages: [page("/employer/postings", "Openings")],
    },
    {
      href: "/employer/applications",
      icon: "file-text",
      id: "applications",
      label: "Applications",
      pages: [page("/employer/applications", "Applications")],
    },
    {
      href: "/employer/placements",
      icon: "users",
      id: "hosted",
      label: "Hosted students",
      pages: [page("/employer/placements", "Hosted students")],
    },
  ],
  student: [
    {
      href: "/student",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/student", "Home")],
    },
    {
      href: "/student/postings",
      icon: "briefcase",
      id: "internships",
      label: "Internships",
      pages: [
        page("/student/postings", "Open postings"),
        page("/student/applications", "My applications"),
      ],
    },
    {
      href: "/student/placement",
      icon: "clipboard-list",
      id: "internship",
      label: "My internship",
      pages: [
        page("/student/placement", "Initial folder"),
        page("/student/war", "Weekly reports"),
        page("/student/journal", "Journal"),
        page("/student/records", "OJT records"),
      ],
    },
    {
      href: "/student/templates",
      icon: "book-open",
      id: "forms",
      label: "School forms",
      pages: [page("/student/templates", "Forms and instructions")],
    },
  ],
};

/** The account and privacy links. They sit outside the work destinations. */
const utilitiesForRole: Record<RoleKey, readonly WorkPage[]> = {
  admin: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
  ],
  adviser: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
  ],
  auditor: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
  ],
  employer: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
  ],
  student: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
    page("/student/data-requests", "Data requests"),
  ],
};

export const accountUtilities = (role: RoleKey): readonly WorkPage[] =>
  utilitiesForRole[role];

/** A page sits in the section of a link that covers its path. */
const isWithin = (pathname: string, href: string): boolean =>
  pathname === href || pathname.startsWith(`${href}/`);

/**
 * The section that holds a path. The longest matching link wins, so a deep
 * page marks the section of its own page list.
 */
export const sectionOfPath = (
  role: RoleKey,
  pathname: string
): WorkSection | null => {
  const matches = workSections[role].flatMap((section) =>
    [
      section.href,
      ...section.pages.map((item) => item.href),
      ...(section.extraPrefixes ?? []),
    ]
      .filter((href) => isWithin(pathname, href))
      .map((href) => ({ href, section }))
  );
  const [best] = matches.toSorted(
    (left, right) => right.href.length - left.href.length
  );
  return best?.section ?? null;
};

/** One link of a section is the current page. */
export const isCurrentPage = (pathname: string, href: string): boolean =>
  pathname === href;
