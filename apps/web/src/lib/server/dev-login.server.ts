export type DevRole =
  | "admin"
  | "adviser"
  | "auditor"
  | "company_representative"
  | "student";

export const DEV_ROLE_LABELS: Record<DevRole, string> = {
  admin: "Admin",
  adviser: "Adviser",
  auditor: "Auditor",
  company_representative: "Company representative",
  student: "Student",
};

export const DEV_ROLE_ORDER: readonly DevRole[] = [
  "admin",
  "adviser",
  "auditor",
  "company_representative",
  "student",
];

export const DEV_ACCOUNT_ORDER: readonly { role: DevRole; slug: string }[] = [
  { role: "admin", slug: "seed-admin" },
  { role: "adviser", slug: "scenario-adviser" },
  { role: "auditor", slug: "scenario-auditor" },
  { role: "company_representative", slug: "scenario-employer" },
  { role: "company_representative", slug: "scenario-employer-2" },
  { role: "company_representative", slug: "scenario-employer-3" },
  { role: "company_representative", slug: "scenario-employer-4" },
  { role: "company_representative", slug: "scenario-employer-5" },
  { role: "student", slug: "scenario-student" },
  { role: "student", slug: "scenario-student-2" },
  { role: "student", slug: "scenario-student-3" },
  { role: "student", slug: "scenario-student-4" },
  { role: "student", slug: "scenario-student-5" },
  { role: "student", slug: "scenario-student-6" },
];

export const devLoginAvailable = (isDev: boolean, appEnv: string) =>
  isDev && appEnv === "development";

const roleAliases = new Map<string, DevRole>([
  ["admin", "admin"],
  ["adviser", "adviser"],
  ["advisor", "adviser"],
  ["auditor", "auditor"],
  ["company", "company_representative"],
  ["company-representative", "company_representative"],
  ["employer", "company_representative"],
  ["student", "student"],
]);

export const devRoleAlias = (value: string) => {
  const normalized = value
    .trim()
    .toLowerCase()
    .replaceAll("_", "-")
    .replaceAll(" ", "-");

  return roleAliases.get(normalized) ?? null;
};
