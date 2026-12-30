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

interface WorkPage {
  href: string;
  label: string;
}

export interface WorkSection {
  extraPrefixes?: readonly string[];

  href: string;
  icon: WorkNavIcon;

  id: string;
  label: string;

  pages: readonly WorkPage[];
}

const page = (href: string, label: string) => ({ href, label });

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
        page("/admin/courses", "Courses"),
      ],
    },
    {
      extraPrefixes: ["/admin/settings"],
      href: "/admin/students",
      icon: "users",
      id: "people",
      label: "People",
      pages: [
        page("/admin/students", "Students"),
        page("/admin/staff", "Staff accounts"),
        page("/admin/corrections", "Account corrections"),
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
        page("/admin/verification", "Verification assignments"),
      ],
    },
    {
      href: "/admin/audit",
      icon: "clipboard-list",
      id: "records",
      label: "Records",
      pages: [
        page("/admin/audit", "Audit trail"),
        page("/admin/system-health", "System Health"),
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
      href: "/adviser/questions",
      icon: "graduation-cap",
      id: "students",
      label: "Students",
      pages: [page("/adviser/questions", "Student questions")],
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
      href: "/adviser/cohorts",
      icon: "clock",
      id: "hours",
      label: "Hours targets",
      pages: [page("/adviser/cohorts", "Cohort limits")],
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
      pages: [
        page("/auditor/queue", "Review requests"),
        page("/auditor/corrections", "Account corrections"),
        page("/auditor/evidence", "Evidence renewals"),
        page("/auditor/postings", "Posting takedowns"),
        page("/auditor/companies", "Company directory"),
        page("/auditor/reports", "Company reports"),
      ],
    },
  ],
  company_representative: [
    {
      href: "/company-representative",
      icon: "layout-dashboard",
      id: "home",
      label: "Home",
      pages: [page("/company-representative", "Home")],
    },
    {
      href: "/company-representative/authority",
      icon: "building",
      id: "company",
      label: "Company",
      pages: [
        page("/company-representative/authority", "Company requests"),
        page("/company-representative/registration", "Company registration"),
        page("/company-representative/evidence", "Evidence renewals"),
      ],
    },
    {
      href: "/company-representative/postings",
      icon: "briefcase",
      id: "openings",
      label: "Openings",
      pages: [page("/company-representative/postings", "Openings")],
    },
    {
      href: "/company-representative/applications",
      icon: "file-text",
      id: "applications",
      label: "Applications",
      pages: [
        page("/company-representative/applications", "Applications"),
        page("/company-representative/inbox", "Inbox"),
      ],
    },
    {
      href: "/company-representative/placements",
      icon: "users",
      id: "hosted",
      label: "Hosted students",
      pages: [page("/company-representative/placements", "Hosted students")],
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
        page("/student/postings", "Explore internships"),
        page("/student/saved", "Saved"),
        page("/student/applications", "My applications"),
        page("/student/external", "External internship"),
      ],
    },
    {
      href: "/student/placement",
      icon: "clipboard-list",
      id: "ojt",
      label: "My OJT",
      pages: [
        page("/student/placement", "My placement"),
        page("/student/requirements", "Requirements"),
        page("/student/journal", "Daily journal"),
        page("/student/time-records", "Time records"),
        page("/student/war", "Weekly reports"),
        page("/student/records", "OJT records"),
      ],
    },
    {
      href: "/student/templates",
      icon: "book-open",
      id: "resources",
      label: "Resources",
      pages: [
        page("/student/templates", "Forms and templates"),
        page("/student/announcements", "Announcements"),
        page("/student/requests", "Help and requests"),
      ],
    },
  ],
};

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
  company_representative: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
  ],
  student: [
    page("/privacy", "Privacy statement"),
    page("/terms-and-conditions", "Terms and conditions"),
    page("/student/data-requests", "Data requests"),
  ],
};

const accountPaths: Record<RoleKey, { profile: string; security: string }> = {
  admin: {
    profile: "/admin/settings/profile",
    security: "/admin/settings/security",
  },
  adviser: { profile: "/adviser/profile", security: "/adviser/security" },
  auditor: { profile: "/auditor/profile", security: "/auditor/security" },
  company_representative: {
    profile: "/company-representative/profile",
    security: "/company-representative/security",
  },
  student: { profile: "/student/profile", security: "/student/security" },
};

export const accountPathsFor = (role: RoleKey) => accountPaths[role];

export const accountUtilities = (role: RoleKey) => {
  const paths = accountPathsFor(role);

  return [
    page(paths.profile, "Profile"),
    page(paths.security, "Account security"),
    ...utilitiesForRole[role],
  ];
};

const isWithin = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export const sectionOfPath = (role: RoleKey, pathname: string) => {
  const matches = workSections[role].flatMap((section) =>
    [
      section.href,
      ...section.pages.map((item) => item.href),
      ...(section.extraPrefixes ?? []),
    ].flatMap((href) => (isWithin(pathname, href) ? [{ href, section }] : []))
  );

  const [best] = matches.toSorted(
    (left, right) => right.href.length - left.href.length
  );

  return best?.section ?? null;
};

export const isCurrentPage = (pathname: string, href: string) =>
  pathname === href;
