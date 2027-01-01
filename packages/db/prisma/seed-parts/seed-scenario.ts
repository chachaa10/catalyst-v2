import { createHash, randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

import { deriveDisplayName } from "@db/index";
import type { Database } from "@db/index";
import type { JsonValue } from "@prisma/orm-framework/contract/types";
import { and, not, or } from "@prisma/orm-postgres/orm-client";
import { Effect } from "effect";

const scryptAsync = promisify<string, string, number, ScryptOptions, Buffer>(
  scrypt
);

const hashPassword = async (password: string) => {
  const salt = randomBytes(16).toString("hex");

  const derived = await scryptAsync(password.normalize("NFKC"), salt, 64, {
    N: 16_384,
    maxmem: 128 * 16_384 * 16 * 2,
    p: 1,
    r: 16,
  });

  return `${salt}:${derived.toString("hex")}`;
};

const SEED_PASSWORD = "Qwert1234";

const ignoreLog = (message: string) => message.length;

const date = (value: string) => new Date(`${value}T00:00:00.000Z`);
const day = (value: string) => value;
const timestamp = (value: string) => new Date(value);

const json = (value: JsonValue) => value;

const weekdayDates = (start: string, end: string) => {
  const dates: string[] = [];
  let cursor = date(start).getTime();
  const last = date(end).getTime();

  while (cursor <= last) {
    const weekday = new Date(cursor).getUTCDay();

    if (weekday !== 0 && weekday !== 6) {
      dates.push(new Date(cursor).toISOString().slice(0, 10));
    }

    cursor += 86_400_000;
  }

  return dates;
};

const DATA_JOURNAL_TASKS = [
  [
    "Validated 120 rows of daily sales entries in the branch spreadsheet and flagged eight missing invoice numbers for the accounting team.",
    "Spreadsheet validation and invoice reconciliation",
    null,
  ],
  [
    "Prepared the weekly collections summary and checked totals against the cashiering report before sending it to the supervisor.",
    "Report preparation and figure checking",
    null,
  ],
  [
    "Cleaned and deduplicated the customer contact list, then documented the corrected records for the CRM update.",
    "Data cleaning and documentation",
    null,
  ],
  [
    "Built a Monday operations dashboard in Excel using pivot tables for branch sales and delayed deliveries.",
    "Excel dashboards and pivot tables",
    null,
  ],
  [
    "Encoded three days of delivery receipts and matched each reference number with the dispatch log.",
    "Records encoding and cross-checking",
    null,
  ],
  [
    "Reviewed the stock movement report against the warehouse count and listed items with unusual variances.",
    "Inventory analysis and exception reporting",
    "Waiting for the Marilao branch to confirm two stock adjustments.",
  ],
  [
    "Updated the service request tracker and summarized the most common client concerns for the weekly meeting.",
    "Tracker maintenance and written summaries",
    null,
  ],
  [
    "Tested the new reporting template with sample branch data and noted formatting issues for the developer.",
    "Template testing and quality checks",
    null,
  ],
  [
    "Prepared charts for the monthly management review and checked the figures against the approved finance file.",
    "Data visualization and presentation preparation",
    null,
  ],
  [
    "Documented the steps for cleaning duplicate entries so the next intern can follow the same process.",
    "Process documentation",
    null,
  ],
] as const;

const HEALTH_JOURNAL_TASKS = [
  [
    "Encoded patient admission and discharge summaries into the health information system and checked record numbers against the ward logbook.",
    "Health records encoding and verification",
    null,
  ],
  [
    "Sorted outpatient consultation forms by date and confirmed that each form had a complete patient reference number.",
    "Records sorting and completeness checks",
    null,
  ],
  [
    "Prepared the daily census summary for the nursing station and reconciled the totals with the admission log.",
    "Census reporting and reconciliation",
    null,
  ],
  [
    "Reviewed scanned laboratory requests for legibility and returned incomplete forms to the receiving window.",
    "Document quality review",
    null,
  ],
  [
    "Updated the master list of active patient records and marked discharged cases for archiving.",
    "Master list maintenance and archiving",
    null,
  ],
  [
    "Assisted the records officer with releasing certified copies and logged each release in the request register.",
    "Records release and register upkeep",
    null,
  ],
  [
    "Encoded vital signs from the triage sheets and flagged entries with missing time stamps for the nurses to confirm.",
    "Clinical data encoding and exception flagging",
    null,
  ],
  [
    "Organized the physical folders for the medical records room according to the filing guide.",
    "Physical records management",
    null,
  ],
  [
    "Prepared the weekly records completeness report for the health information committee.",
    "Reporting and committee preparation",
    null,
  ],
  [
    "Observed the discharge clearance process and documented the steps followed by the ward clerk.",
    "Workflow observation and documentation",
    null,
  ],
] as const;

const LOGISTICS_JOURNAL_TASKS = [
  [
    "Checked delivery manifests against dispatch records and encoded discrepancies for the operations supervisor.",
    "Manifest checking and discrepancy reporting",
    null,
  ],
  [
    "Updated the shipment tracker with pickup times and delivery status for twelve provincial routes.",
    "Shipment tracking and data entry",
    null,
  ],
  [
    "Prepared the daily load summary and confirmed that truck assignments matched the dispatch board.",
    "Load planning support",
    null,
  ],
  [
    "Received supplier invoices for fuel and toll charges and matched them against trip records.",
    "Billing verification and trip matching",
    null,
  ],
  [
    "Check-counted warehouse stocks for packaging materials and updated the reorder list.",
    "Inventory counting and reorder monitoring",
    null,
  ],
  [
    "Filed signed delivery receipts by route and scanned the missing proof-of-delivery copies.",
    "Proof-of-delivery filing and scanning",
    null,
  ],
  [
    "Prepared the weekly on-time delivery report and highlighted routes with repeated delays.",
    "Operations reporting and trend review",
    null,
  ],
  [
    "Coordinated with drivers by phone to confirm arrival times and recorded updates in the dispatch log.",
    "Dispatch coordination and communication",
    null,
  ],
  [
    "Reviewed warehouse safety checklist entries and reported missing signatures to the supervisor.",
    "Safety checklist review",
    null,
  ],
  [
    "Documented the receiving process for new stock so the procedure can be shared with new staff.",
    "Process documentation and standardization",
    null,
  ],
] as const;

const weekSummary = (
  role: string,
  company: string,
  weekNumber: number,
  skills: string
) =>
  `Recorded the assigned ${role} tasks at ${company} for week ${weekNumber}. Completed daily logs, coordinated with the supervisor, and submitted the signed weekly accomplishment report. Skills developed: ${skills}.`;

export const seedScenario = async (
  prisma: Database,
  log: (message: string) => void = ignoreLog
) => {
  log("Scenario: seeding accounts and companies.");

  const institution = await prisma.orm.public.Institution.where({
    slug: "main",
  }).firstOrThrow();

  const programs = await prisma.orm.public.Program.where({
    archivedAt: null,
    institutionId: institution.id,
  }).all();

  const programBySlug = new Map<string, (typeof programs)[number]>(
    programs.map((program) => [String(program.slug), program])
  );

  const bsis = programBySlug.get("bsis");
  const bsa = programBySlug.get("bsa");
  const bsais = programBySlug.get("bsais");
  const bsba = programBySlug.get("bsba");

  if (!bsis || !bsa || !bsais || !bsba) {
    throw new Error("Required academic programs are missing.");
  }

  const term = await prisma.orm.public.AcademicTerm.where({
    slug: "seed-term",
  }).firstOrThrow();

  const section = await prisma.orm.public.Section.where({
    slug: "seed-section-bsis",
  }).firstOrThrow();

  const termsPolicy = await prisma.orm.public.PolicyDocument.where({
    slug: "terms-and-conditions-v1",
  }).firstOrThrow();

  const privacyPolicy = await prisma.orm.public.PolicyDocument.where({
    slug: "data-privacy-notice-v1",
  }).firstOrThrow();

  const admin = await prisma.orm.public.User.where({
    slug: "seed-admin",
  }).firstOrThrow();

  const skillsSeed: readonly (readonly [string, string])[] = [
    ["data-analysis", "Data analysis"],
    ["reporting", "Reporting"],
    ["documentation", "Documentation"],
    ["presentation", "Presentation"],
    ["records-management", "Records management"],
    ["scheduling", "Scheduling"],
    ["database-basics", "Database basics"],
    ["spreadsheet-tools", "Spreadsheet tools"],
    ["technical-support", "Technical support"],
    ["process-improvement", "Process improvement"],
    ["quality-checks", "Quality checks"],
    ["team-coordination", "Team coordination"],
    ["communication", "Communication"],
    ["customer-service", "Customer service"],
    ["bookkeeping", "Bookkeeping"],
    ["patient-records", "Patient records"],
  ];

  const skills = await Promise.all(
    skillsSeed.map(
      async ([slug, name]) =>
        await prisma.orm.public.Skill.upsert({
          create: { archivedAt: null, name, slug },
          update: { archivedAt: null, name },
          conflictOn: ["slug"],
        })
    )
  );

  const skillBySlug = new Map<string, (typeof skills)[number]>(
    skills.map((skill) => [String(skill.slug), skill])
  );

  const passwordHash = await hashPassword(SEED_PASSWORD);

  const createUser = async (data: {
    birthday?: string;
    email: string;
    employeeId?: string;
    gender?: string;
    givenName: string;
    institutionId?: bigint;
    middleName?: string;
    phoneNumber?: string;
    postalCode?: string;
    role:
      | "admin"
      | "adviser"
      | "auditor"
      | "company_representative"
      | "student";
    slug: string;
    staffSlug?: string;
    studentId?: string;
    bio?: string;
    preferredLocations?: string;
    surname: string;
    address?: string;
  }) => {
    const name = deriveDisplayName({
      ...(data.middleName !== undefined && { middleName: data.middleName }),
      givenName: data.givenName,
      surname: data.surname,
    });

    const fields = {
      address: data.address ?? null,
      birthday: data.birthday === undefined ? null : day(data.birthday),
      email: data.email,
      emailVerified: true,
      gender: data.gender ?? null,
      givenName: data.givenName,
      middleName: data.middleName ?? null,
      name,
      phoneNumber: data.phoneNumber ?? null,
      postalCode: data.postalCode ?? null,
      role: data.role,
      status: "active" as const,
      surname: data.surname,
      termsPolicyId: termsPolicy.id,
      ...(data.institutionId !== undefined && {
        institutionId: data.institutionId,
      }),
    };

    const user = await prisma.orm.public.User.upsert({
      create: { slug: data.slug, ...fields },
      update: fields,
      conflictOn: ["slug"],
    });

    await prisma.orm.public.Account.upsert({
      create: {
        accountId: String(user.id),
        password: passwordHash,
        providerId: "credential",
        userId: user.id,
      },
      update: { password: passwordHash },
      conflictOn: ["providerId", "accountId"],
    });

    await prisma.orm.public.PolicyAcceptance.upsert({
      create: {
        acceptedAt: timestamp("2026-06-03T02:00:00.000Z"),
        ipAddress: "127.0.0.1",
        privacyPolicyId: privacyPolicy.id,
        termsPolicyId: termsPolicy.id,
        userId: user.id,
        userAgent: "Catalyst seed setup",
      },
      update: {},
      conflictOn: ["userId", "termsPolicyId", "privacyPolicyId"],
    });

    if (data.employeeId !== undefined && data.staffSlug !== undefined) {
      await prisma.orm.public.StaffProfile.upsert({
        create: {
          employeeId: data.employeeId,
          slug: data.staffSlug,
          userId: user.id,
        },
        update: { employeeId: data.employeeId },
        conflictOn: ["userId"],
      });
    }

    return user;
  };

  const upsertFile = async (data: {
    filename: string;
    slug: string;
    uploadedById: bigint;
    visibility?: "private" | "public";
  }) => {
    const sizeBytes = BigInt(
      140_000 + ((data.filename.length * 3911) % 520_000)
    );

    return await prisma.orm.public.File.upsert({
      create: {
        checksumSha256: createHash("sha256").update(data.slug).digest("hex"),
        mimeType: data.filename.endsWith(".docx")
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/pdf",
        originalFilename: data.filename,
        scanStatus: "clean",
        sizeBytes,
        slug: data.slug,
        storageKey: `seed/scenario/${data.slug}/${data.filename}`,
        uploadedById: data.uploadedById,
        visibility: data.visibility ?? "private",
      },
      update: {
        originalFilename: data.filename,
        scanStatus: "clean",
        uploadedById: data.uploadedById,
        visibility: data.visibility ?? "private",
      },
      conflictOn: ["slug"],
    });
  };

  const adviser = await createUser({
    address: "18 Burgos Street, Barangay Poblacion, Bocaue, Bulacan",
    birthday: "1982-04-18",
    email: "adviser1@example.com",
    employeeId: "FAC-2018-0142",
    gender: "Female",
    givenName: "Ma. Elena",
    institutionId: institution.id,
    middleName: "Cruz",
    phoneNumber: "+63 917 555 0101",
    postalCode: "3018",
    role: "adviser",
    slug: "scenario-adviser",
    staffSlug: "scenario-adviser-staff",
    surname: "Bautista",
  });

  const auditor = await createUser({
    address: "Unit 4B, Villa Remedios, Santa Maria, Bulacan",
    birthday: "1988-11-02",
    email: "auditor1@example.com",
    employeeId: "AUD-2024-006",
    gender: "Female",
    givenName: "Patricia",
    institutionId: institution.id,
    middleName: "Villanueva",
    phoneNumber: "+63 918 555 0102",
    postalCode: "3022",
    role: "auditor",
    slug: "scenario-auditor",
    staffSlug: "scenario-auditor-staff",
    surname: "Garcia",
  });

  const employer1 = await createUser({
    address: "12 Del Pilar Street, Barangay Igulot, Bocaue, Bulacan",
    birthday: "1985-07-21",
    email: "employer1@example.com",
    gender: "Male",
    givenName: "Marco",
    middleName: "Antonio",
    phoneNumber: "+63 917 555 0111",
    postalCode: "3018",
    role: "company_representative",
    slug: "scenario-employer",
    surname: "Reyes",
  });

  const employer2 = await createUser({
    address: "Km. 34 MacArthur Highway, Marilao, Bulacan",
    birthday: "1980-02-14",
    email: "employer2@example.com",
    gender: "Male",
    givenName: "Ramon",
    middleName: "Aquino",
    phoneNumber: "+63 917 555 0112",
    postalCode: "3019",
    role: "company_representative",
    slug: "scenario-employer-2",
    surname: "Cruz",
  });

  const employer3 = await createUser({
    address: "45 Rizal Street, Bocaue, Bulacan",
    birthday: "1979-09-30",
    email: "employer3@example.com",
    gender: "Female",
    givenName: "Liza",
    middleName: "Fernandez",
    phoneNumber: "+63 917 555 0113",
    postalCode: "3018",
    role: "company_representative",
    slug: "scenario-employer-3",
    surname: "Fernandez",
  });

  const employer4 = await createUser({
    address: "8 Mabini Street, Bocaue, Bulacan",
    birthday: "1986-05-09",
    email: "employer4@example.com",
    gender: "Female",
    givenName: "Elena",
    middleName: "Ramos",
    phoneNumber: "+63 917 555 0114",
    postalCode: "3018",
    role: "company_representative",
    slug: "scenario-employer-4",
    surname: "Ramos",
  });

  const employer5 = await createUser({
    address: "Km. 38 North Luzon Expressway, Bocaue, Bulacan",
    birthday: "1983-12-01",
    email: "employer5@example.com",
    gender: "Male",
    givenName: "Antonio",
    middleName: "Lim",
    phoneNumber: "+63 917 555 0115",
    postalCode: "3018",
    role: "company_representative",
    slug: "scenario-employer-5",
    surname: "Lim",
  });

  const student1 = await createUser({
    address: "24 Mabini Street, Barangay Sulucan, Bocaue, Bulacan",
    birthday: "2004-03-12",
    email: "student1@example.com",
    gender: "Female",
    givenName: "Maria Angelica",
    institutionId: institution.id,
    middleName: "Dizon",
    phoneNumber: "+63 917 555 0142",
    postalCode: "3018",
    role: "student",
    slug: "scenario-student",
    surname: "Santos",
  });

  const student2 = await createUser({
    address: "11 Bonifacio Street, Barangay Bundukan, Bocaue, Bulacan",
    birthday: "2003-10-04",
    email: "student2@example.com",
    gender: "Male",
    givenName: "Juan Miguel",
    institutionId: institution.id,
    middleName: "Ramos",
    phoneNumber: "+63 918 555 0143",
    postalCode: "3018",
    role: "student",
    slug: "scenario-student-2",
    surname: "Dela Cruz",
  });

  const student3 = await createUser({
    address: "6 Luna Street, Barangay Bambang, Bocaue, Bulacan",
    birthday: "2004-01-19",
    email: "student3@example.com",
    gender: "Female",
    givenName: "Beatrice Anne",
    institutionId: institution.id,
    middleName: "Gonzales",
    phoneNumber: "+63 919 555 0144",
    postalCode: "3018",
    role: "student",
    slug: "scenario-student-3",
    surname: "Lim",
  });

  const student4 = await createUser({
    address: "17 Magsaysay Street, Barangay Binang 1st, Bocaue, Bulacan",
    birthday: "2003-06-28",
    email: "student4@example.com",
    gender: "Male",
    givenName: "Carlos Gabriel",
    institutionId: institution.id,
    middleName: "Mercado",
    phoneNumber: "+63 920 555 0145",
    postalCode: "3018",
    role: "student",
    slug: "scenario-student-4",
    surname: "Ramos",
  });

  const student5 = await createUser({
    address: "39 Quezon Street, Barangay Bunlo, Bocaue, Bulacan",
    birthday: "2004-08-07",
    email: "student5@example.com",
    gender: "Female",
    givenName: "Ana Patricia",
    institutionId: institution.id,
    middleName: "Cruz",
    phoneNumber: "+63 921 555 0146",
    postalCode: "3018",
    role: "student",
    slug: "scenario-student-5",
    surname: "Cruz",
  });

  const student6 = await createUser({
    address: "21 Aguinaldo Street, Barangay Buguion, Bocaue, Bulacan",
    birthday: "2003-12-15",
    email: "student6@example.com",
    gender: "Male",
    givenName: "Mark Joseph",
    institutionId: institution.id,
    middleName: "Garcia",
    phoneNumber: "+63 922 555 0147",
    postalCode: "3018",
    role: "student",
    slug: "scenario-student-6",
    surname: "Garcia",
  });

  const studentUsers = [
    {
      bio: "Fourth-year BSIS student focused on data reporting and business intelligence. Interested in junior analyst roles.",
      preferredLocations: "Bocaue, Bulacan; Marilao, Bulacan",
      studentId: "20230145",
      user: student1,
    },
    {
      bio: "Fourth-year BSIS student interested in quality assurance, technical support, and logistics systems.",
      preferredLocations: "Bocaue, Bulacan; Marilao, Bulacan",
      studentId: "20230152",
      user: student2,
    },
    {
      bio: "Fourth-year BSIS student interested in health information systems and records management.",
      preferredLocations: "Bocaue, Bulacan; Balagtas, Bulacan",
      studentId: "20230167",
      user: student3,
    },
    {
      bio: "Fourth-year BSIS student with experience in inventory tracking and dispatch reporting.",
      preferredLocations: "Marilao, Bulacan; Bocaue, Bulacan",
      studentId: "20230173",
      user: student4,
    },
    {
      bio: "Fourth-year BSIS student interested in supply chain coordination and office administration.",
      preferredLocations: "Bocaue, Bulacan; Santa Maria, Bulacan",
      studentId: "20230181",
      user: student5,
    },
    {
      bio: "Fourth-year BSIS student looking for onsite quality assurance and IT support training.",
      preferredLocations: "Bocaue, Bulacan; Balagtas, Bulacan",
      studentId: "20230188",
      user: student6,
    },
  ];

  const resumeFiles = new Map<bigint, bigint>();

  await Promise.all(
    studentUsers.map(async (entry) => {
      const resume = await upsertFile({
        filename: `${entry.user.surname}-${entry.user.givenName}-Resume.pdf`,
        slug: `scenario-resume-${entry.user.slug}`,
        uploadedById: entry.user.id,
      });

      resumeFiles.set(entry.user.id, resume.id);

      await prisma.orm.public.StudentProfile.upsert({
        create: {
          bio: entry.bio,
          preferredLocations: entry.preferredLocations,
          resumeFileId: resume.id,
          studentId: entry.studentId,
          userId: entry.user.id,
        },
        update: {
          bio: entry.bio,
          preferredLocations: entry.preferredLocations,
          resumeFileId: resume.id,
          studentId: entry.studentId,
        },
        conflictOn: ["userId"],
      });
    })
  );

  const endorsements = new Map<bigint, bigint>();

  await Promise.all(
    studentUsers.map(async (entry) => {
      const endorsement = await upsertFile({
        filename: `Endorsement-Letter-${entry.user.givenName}-${entry.user.surname}.pdf`,
        slug: `scenario-endorsement-${entry.user.slug}`,
        uploadedById: adviser.id,
      });

      endorsements.set(entry.user.id, endorsement.id);
    })
  );

  const skillLinks = {
    "scenario-student": [
      "data-analysis",
      "spreadsheet-tools",
      "database-basics",
      "reporting",
      "documentation",
    ],
    "scenario-student-2": [
      "quality-checks",
      "technical-support",
      "communication",
      "team-coordination",
    ],
    "scenario-student-3": [
      "documentation",
      "records-management",
      "patient-records",
      "quality-checks",
      "communication",
    ],
    "scenario-student-4": [
      "scheduling",
      "records-management",
      "spreadsheet-tools",
      "team-coordination",
      "process-improvement",
    ],
    "scenario-student-5": [
      "records-management",
      "communication",
      "customer-service",
      "spreadsheet-tools",
    ],
    "scenario-student-6": [
      "quality-checks",
      "technical-support",
      "documentation",
      "reporting",
    ],
  } satisfies Record<string, readonly string[]>;

  await Promise.all(
    studentUsers.map(async (entry) => {
      const slugs =
        Object.entries(skillLinks).find(
          ([slug]) => slug === entry.user.slug
        )?.[1] ?? [];

      await Promise.all(
        slugs.map(async (slug) => {
          const skill = skillBySlug.get(slug);

          if (skill === undefined) {
            throw new Error(`Scenario skill missing: ${slug}`);
          }

          await prisma.orm.public.StudentSkill.upsert({
            create: { skillId: skill.id, studentId: entry.user.id },
            update: {},
            conflictOn: ["studentId", "skillId"],
          });
        })
      );
    })
  );

  log("Scenario: accounts seeded. Seeding companies.");

  const companySeeds = [
    {
      slug: "scenario-company",
      registeredName: "Primera Digital Solutions Inc.",
      industry: "Information Technology",
      description:
        "Provides business software support, data reporting, and cloud operations services to retail and logistics companies in Central Luzon.",
      address: "2F St. Martin Building, 118 MacArthur Highway, Bocaue, Bulacan",
      contactEmail: "careers@primeradigital.example",
      contactPhone: "+63 44 692 4180",
      website: "https://primeradigital.example",
      registrationNumber: "SEC-2021-084731",
      status: "verified" as const,
      statusReason: null,
      employer: employer1,
      submittedBy: employer1,
      verifiedBy: auditor,
      verifiedAt: timestamp("2026-06-18T02:00:00.000Z"),
      branchAddresses: [
        "2F St. Martin Building, 118 MacArthur Highway, Bocaue, Bulacan",
        "Unit 1204 One Ayala Tower, Ayala Avenue, Makati City",
      ],
    },
    {
      slug: "northstar-logistics",
      registeredName: "Northstar Logistics and Freight Corporation",
      industry: "Logistics and Supply Chain",
      description:
        "Operates provincial freight forwarding, warehousing, and last-mile delivery coordination for Central Luzon clients.",
      address: "Km. 34 MacArthur Highway, Marilao, Bulacan",
      contactEmail: "hr@northstarlogistics.example",
      contactPhone: "+63 44 711 2850",
      website: "https://northstarlogistics.example",
      registrationNumber: "SEC-2018-052118",
      status: "verified" as const,
      statusReason: null,
      employer: employer2,
      submittedBy: employer2,
      verifiedBy: auditor,
      verifiedAt: timestamp("2026-07-02T03:00:00.000Z"),
      branchAddresses: [
        "Km. 34 MacArthur Highway, Marilao, Bulacan",
        "Warehouse 2, First Bulacan Industrial City, Malolos, Bulacan",
      ],
    },
    {
      slug: "bulacan-medical-center",
      registeredName: "Bulacan Community Medical Center",
      industry: "Healthcare",
      description:
        "Runs outpatient clinics, diagnostic services, and community health programs for residents of Bocaue and nearby towns.",
      address: "45 Rizal Street, Barangay Poblacion, Bocaue, Bulacan",
      contactEmail: "admin@bulacanmedical.example",
      contactPhone: "+63 44 692 7710",
      website: "https://bulacanmedical.example",
      registrationNumber: "SEC-2015-031902",
      status: "verified" as const,
      statusReason: null,
      employer: employer3,
      submittedBy: employer3,
      verifiedBy: auditor,
      verifiedAt: timestamp("2026-07-08T01:30:00.000Z"),
      branchAddresses: ["45 Rizal Street, Barangay Poblacion, Bocaue, Bulacan"],
    },
    {
      slug: "santos-cruz-associates",
      registeredName: "Santos, Cruz & Associates CPAs",
      industry: "Accounting",
      description:
        "Provides bookkeeping, payroll, and tax filing support to small and medium enterprises in Bulacan.",
      address: "8 Mabini Street, Barangay Sulucan, Bocaue, Bulacan",
      contactEmail: "admin@santoscruzcpas.example",
      contactPhone: "+63 44 692 3341",
      website: "https://santoscruzcpas.example",
      registrationNumber: "SEC-2022-095510",
      status: "pending_verification" as const,
      statusReason: "Awaiting review of submitted registration documents.",
      employer: employer4,
      submittedBy: employer4,
      verifiedBy: null,
      verifiedAt: null,
      branchAddresses: ["8 Mabini Street, Barangay Sulucan, Bocaue, Bulacan"],
    },
    {
      slug: "greenfield-foods",
      registeredName: "Greenfield Foods Manufacturing Corporation",
      industry: "Food Manufacturing",
      description:
        "Processes packaged snack foods and supplies local groceries and institutional buyers in Bulacan.",
      address: "Km. 38 North Luzon Expressway, Bocaue, Bulacan",
      contactEmail: "hr@greenfieldfoods.example",
      contactPhone: "+63 44 692 9025",
      website: null,
      registrationNumber: "SEC-2019-061774",
      status: "needs_revision" as const,
      statusReason:
        "Please upload a clearer copy of the business permit and correct the registered address.",
      employer: employer5,
      submittedBy: employer5,
      verifiedBy: auditor,
      verifiedAt: null,
      branchAddresses: ["Km. 38 North Luzon Expressway, Bocaue, Bulacan"],
    },
  ];

  const companies = new Map<
    string,
    Awaited<ReturnType<typeof prisma.orm.public.Company.upsert>>
  >();

  await Promise.all(
    companySeeds.map(async (seed) => {
      const company = await prisma.orm.public.Company.upsert({
        create: {
          address: seed.address,
          assignedManagerId: auditor.id,
          contactEmail: seed.contactEmail,
          contactPhone: seed.contactPhone,
          createdAt: timestamp("2026-06-05T02:00:00.000Z"),
          description: seed.description,
          employerUserId: seed.employer.id,
          industry: seed.industry,
          institutionId: institution.id,
          registrationNumber: seed.registrationNumber,
          registeredName: seed.registeredName,
          slug: seed.slug,
          source: "employer_registered",
          status: seed.status,
          statusReason: seed.statusReason,
          submittedById: seed.submittedBy.id,
          updatedAt: timestamp("2026-07-08T02:00:00.000Z"),
          verifiedAt: seed.verifiedAt,
          verifiedById: seed.verifiedBy?.id ?? null,
          website: seed.website,
        },
        update: {
          address: seed.address,
          assignedManagerId: auditor.id,
          contactEmail: seed.contactEmail,
          contactPhone: seed.contactPhone,
          description: seed.description,
          employerUserId: seed.employer.id,
          industry: seed.industry,
          registrationNumber: seed.registrationNumber,
          registeredName: seed.registeredName,
          status: seed.status,
          statusReason: seed.statusReason,
          submittedById: seed.submittedBy.id,
          verifiedAt: seed.verifiedAt,
          verifiedById: seed.verifiedBy?.id ?? null,
          website: seed.website,
        },
        conflictOn: ["slug"],
      });

      companies.set(seed.slug, company);

      await Promise.all(
        seed.branchAddresses.map(async (address) => {
          await prisma.orm.public.CompanyBranch.upsert({
            create: { address, companyId: company.id },
            update: {},
            conflictOn: ["companyId", "address"],
          });
        })
      );
    })
  );

  const companyData = (slug: string) => {
    const company = companies.get(slug);

    if (company === undefined) {
      throw new Error(`Scenario company missing: ${slug}`);
    }

    return company;
  };

  const repSeeds = [
    {
      companySlug: "scenario-company",
      slug: "scenario-company-representative-employer",
      user: employer1,
      fullName: "Marco Antonio Reyes",
      email: "employer1@example.com",
      jobTitle: "IT Operations Manager",
      phone: "+63 917 555 0111",
      authorized: true,
    },
    {
      companySlug: "scenario-company",
      slug: "scenario-company-representative-hr",
      user: null,
      fullName: "Liza Morales",
      email: "hr@primeradigital.example",
      jobTitle: "HR Officer",
      phone: "+63 44 692 4181",
      authorized: false,
    },
    {
      companySlug: "northstar-logistics",
      slug: "scenario-company-representative-northstar",
      user: employer2,
      fullName: "Ramon Aquino Cruz",
      email: "employer2@example.com",
      jobTitle: "Operations Director",
      phone: "+63 917 555 0112",
      authorized: true,
    },
    {
      companySlug: "bulacan-medical-center",
      slug: "scenario-company-representative-medical",
      user: employer3,
      fullName: "Liza Fernandez",
      email: "employer3@example.com",
      jobTitle: "HR Manager",
      phone: "+63 917 555 0113",
      authorized: true,
    },
    {
      companySlug: "santos-cruz-associates",
      slug: "scenario-company-representative-cpas",
      user: employer4,
      fullName: "Elena Ramos",
      email: "employer4@example.com",
      jobTitle: "Managing Partner",
      phone: "+63 917 555 0114",
      authorized: true,
    },
    {
      companySlug: "greenfield-foods",
      slug: "scenario-company-representative-greenfield",
      user: employer5,
      fullName: "Antonio Lim",
      email: "employer5@example.com",
      jobTitle: "Plant Administrator",
      phone: "+63 917 555 0115",
      authorized: true,
    },
  ];

  await Promise.all(
    repSeeds.map(async (rep) => {
      const company = companyData(rep.companySlug);

      await prisma.orm.public.CompanyRepresentative.upsert({
        create: {
          companyId: company.id,
          email: rep.email,
          fullName: rep.fullName,
          isAuthorizedRepresentative: rep.authorized,
          jobTitle: rep.jobTitle,
          phoneNumber: rep.phone,
          slug: rep.slug,
          status: "active",
          userId: rep.user?.id ?? null,
          validFrom: timestamp("2026-06-05T02:00:00.000Z"),
        },
        update: {
          email: rep.email,
          fullName: rep.fullName,
          isAuthorizedRepresentative: rep.authorized,
          jobTitle: rep.jobTitle,
          phoneNumber: rep.phone,
          status: "active",
          userId: rep.user?.id ?? null,
        },
        conflictOn: ["slug"],
      });
    })
  );

  const documentSeeds = [
    {
      companySlug: "scenario-company",
      file: "scenario-doc-primera-permit.pdf",
      type: "business_permit" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer1.id,
    },
    {
      companySlug: "scenario-company",
      file: "scenario-doc-primera-registration.pdf",
      type: "registration" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer1.id,
    },
    {
      companySlug: "scenario-company",
      file: "scenario-doc-primera-tax.pdf",
      type: "tax_id" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer1.id,
    },
    {
      companySlug: "scenario-company",
      file: "scenario-doc-primera-authority.pdf",
      type: "proof_of_authority" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer1.id,
    },
    {
      companySlug: "northstar-logistics",
      file: "scenario-doc-northstar-permit.pdf",
      type: "business_permit" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer2.id,
    },
    {
      companySlug: "northstar-logistics",
      file: "scenario-doc-northstar-registration.pdf",
      type: "registration" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer2.id,
    },
    {
      companySlug: "northstar-logistics",
      file: "scenario-doc-northstar-tax.pdf",
      type: "tax_id" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer2.id,
    },
    {
      companySlug: "northstar-logistics",
      file: "scenario-doc-northstar-authority.pdf",
      type: "proof_of_authority" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer2.id,
    },
    {
      companySlug: "bulacan-medical-center",
      file: "scenario-doc-medical-permit.pdf",
      type: "business_permit" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer3.id,
    },
    {
      companySlug: "bulacan-medical-center",
      file: "scenario-doc-medical-registration.pdf",
      type: "registration" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer3.id,
    },
    {
      companySlug: "bulacan-medical-center",
      file: "scenario-doc-medical-tax.pdf",
      type: "tax_id" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer3.id,
    },
    {
      companySlug: "bulacan-medical-center",
      file: "scenario-doc-medical-authority.pdf",
      type: "proof_of_authority" as const,
      status: "accepted" as const,
      feedback: null,
      uploadedById: employer3.id,
    },
    {
      companySlug: "santos-cruz-associates",
      file: "scenario-doc-cpas-permit.pdf",
      type: "business_permit" as const,
      status: "submitted" as const,
      feedback: null,
      uploadedById: employer4.id,
    },
    {
      companySlug: "santos-cruz-associates",
      file: "scenario-doc-cpas-registration.pdf",
      type: "registration" as const,
      status: "submitted" as const,
      feedback: null,
      uploadedById: employer4.id,
    },
    {
      companySlug: "santos-cruz-associates",
      file: "scenario-doc-cpas-tax.pdf",
      type: "tax_id" as const,
      status: "submitted" as const,
      feedback: null,
      uploadedById: employer4.id,
    },
    {
      companySlug: "santos-cruz-associates",
      file: "scenario-doc-cpas-authority.pdf",
      type: "proof_of_authority" as const,
      status: "submitted" as const,
      feedback: null,
      uploadedById: employer4.id,
    },
    {
      companySlug: "greenfield-foods",
      file: "scenario-doc-greenfield-permit.pdf",
      type: "business_permit" as const,
      status: "rejected" as const,
      feedback:
        "The attached permit copy is blurred. Upload a clear scan of the current year permit.",
      uploadedById: employer5.id,
    },
    {
      companySlug: "greenfield-foods",
      file: "scenario-doc-greenfield-registration.pdf",
      type: "registration" as const,
      status: "submitted" as const,
      feedback: null,
      uploadedById: employer5.id,
    },
    {
      companySlug: "greenfield-foods",
      file: "scenario-doc-greenfield-tax.pdf",
      type: "tax_id" as const,
      status: "submitted" as const,
      feedback: null,
      uploadedById: employer5.id,
    },
    {
      companySlug: "greenfield-foods",
      file: "scenario-doc-greenfield-authority.pdf",
      type: "proof_of_authority" as const,
      status: "submitted" as const,
      feedback: null,
      uploadedById: employer5.id,
    },
  ];

  await Promise.all(
    documentSeeds.entries().map(async ([index, doc]) => {
      const company = companyData(doc.companySlug);

      const file = await upsertFile({
        filename: doc.file,
        slug: doc.file,
        uploadedById: doc.uploadedById,
      });

      await prisma.orm.public.CompanyDocument.upsert({
        create: {
          companyId: company.id,
          documentType: doc.type,
          fileId: file.id,
          reviewFeedback: doc.feedback,
          slug: `scenario-company-doc-${index + 1}`,
          status: doc.status,
          versionNo: 1,
        },
        update: {
          documentType: doc.type,
          fileId: file.id,
          reviewFeedback: doc.feedback,
          status: doc.status,
          versionNo: 1,
        },
        conflictOn: ["slug"],
      });
    })
  );

  const reviewSeeds = [
    {
      companySlug: "scenario-company",
      slug: "scenario-company-verification-review",
      decision: "approved" as const,
      previousStatus: "pending_verification",
      newStatus: "verified",
      reason:
        "Business permit, SEC registration, and BIR registration verified.",
      reviewerId: auditor.id,
      createdAt: timestamp("2026-06-18T02:00:00.000Z"),
    },
    {
      companySlug: "northstar-logistics",
      slug: "scenario-company-verification-review-northstar",
      decision: "approved" as const,
      previousStatus: "pending_verification",
      newStatus: "verified",
      reason:
        "Registration documents and authority of representative verified.",
      reviewerId: auditor.id,
      createdAt: timestamp("2026-07-02T03:00:00.000Z"),
    },
    {
      companySlug: "bulacan-medical-center",
      slug: "scenario-company-verification-review-medical",
      decision: "approved" as const,
      previousStatus: "pending_verification",
      newStatus: "verified",
      reason: "Accreditation and registration documents verified.",
      reviewerId: auditor.id,
      createdAt: timestamp("2026-07-08T01:30:00.000Z"),
    },
    {
      companySlug: "greenfield-foods",
      slug: "scenario-company-verification-review-greenfield",
      decision: "revision_requested" as const,
      previousStatus: "pending_verification",
      newStatus: "needs_revision",
      reason:
        "Business permit copy is not readable and the registered address needs correction.",
      reviewerId: auditor.id,
      createdAt: timestamp("2026-07-12T04:00:00.000Z"),
    },
  ];

  await Promise.all(
    reviewSeeds.map(async (review) => {
      const company = companyData(review.companySlug);

      await prisma.orm.public.CompanyVerificationReview.upsert({
        create: {
          companyId: company.id,
          createdAt: review.createdAt,
          decision: review.decision,
          newStatus: review.newStatus,
          previousStatus: review.previousStatus,
          reason: review.reason,
          reviewerId: review.reviewerId,
          slug: review.slug,
        },
        update: {
          decision: review.decision,
          newStatus: review.newStatus,
          previousStatus: review.previousStatus,
          reason: review.reason,
          reviewerId: review.reviewerId,
        },
        conflictOn: ["slug"],
      });
    })
  );

  const ensureVerificationEvent = async (input: {
    action: string;
    actorId: bigint;
    reference: string;
    text: string;
  }) => {
    const existing = await prisma.orm.public.VerificationEvent.where({
      action: input.action,
      actorId: input.actorId,
      reference: input.reference,
    }).first();

    if (existing === null) {
      await prisma.orm.public.VerificationEvent.create({
        action: input.action,
        actorId: input.actorId,
        newValues: {
          status: input.action === "submit" ? "submitted" : input.action,
        },
        reference: input.reference,
        text: input.text,
      });
    }
  };

  const verificationSeeds = [
    {
      reference: "scenario-company",
      applicantId: employer1.id,
      ownerId: auditor.id,
      status: "approved" as const,
      companyName: "Primera Digital Solutions Inc.",
      organizationType: "Corporation",
      industry: "Information Technology",
      city: "Bocaue",
      province: "Bulacan",
      missing: [],
      duplicates: [],
      submittedAt: timestamp("2026-06-10T02:00:00.000Z"),
      completedAt: timestamp("2026-06-18T02:00:00.000Z"),
      activityAt: timestamp("2026-06-18T02:00:00.000Z"),
    },
    {
      reference: "northstar-logistics",
      applicantId: employer2.id,
      ownerId: auditor.id,
      status: "approved" as const,
      companyName: "Northstar Logistics and Freight Corporation",
      organizationType: "Corporation",
      industry: "Logistics and Supply Chain",
      city: "Marilao",
      province: "Bulacan",
      missing: [],
      duplicates: [],
      submittedAt: timestamp("2026-06-22T03:00:00.000Z"),
      completedAt: timestamp("2026-07-02T03:00:00.000Z"),
      activityAt: timestamp("2026-07-02T03:00:00.000Z"),
    },
    {
      reference: "bulacan-medical-center",
      applicantId: employer3.id,
      ownerId: auditor.id,
      status: "approved" as const,
      companyName: "Bulacan Community Medical Center",
      organizationType: "Corporation",
      industry: "Healthcare",
      city: "Bocaue",
      province: "Bulacan",
      missing: [],
      duplicates: [],
      submittedAt: timestamp("2026-06-28T01:00:00.000Z"),
      completedAt: timestamp("2026-07-08T01:30:00.000Z"),
      activityAt: timestamp("2026-07-08T01:30:00.000Z"),
    },
    {
      reference: "santos-cruz-associates",
      applicantId: employer4.id,
      ownerId: auditor.id,
      status: "reviewing" as const,
      companyName: "Santos, Cruz & Associates CPAs",
      organizationType: "Partnership",
      industry: "Accounting",
      city: "Bocaue",
      province: "Bulacan",
      missing: [],
      duplicates: [],
      submittedAt: timestamp("2026-12-18T03:00:00.000Z"),
      completedAt: null,
      activityAt: timestamp("2026-12-22T02:00:00.000Z"),
    },
    {
      reference: "greenfield-foods",
      applicantId: employer5.id,
      ownerId: null,
      status: "revision" as const,
      companyName: "Greenfield Foods Manufacturing Corporation",
      organizationType: "Corporation",
      industry: "Food Manufacturing",
      city: "Bocaue",
      province: "Bulacan",
      missing: ["Clear copy of current business permit"],
      duplicates: [],
      submittedAt: timestamp("2026-07-05T02:00:00.000Z"),
      completedAt: null,
      activityAt: timestamp("2026-07-12T04:00:00.000Z"),
    },
  ];

  await Promise.all(
    verificationSeeds.map(async (request) => {
      await prisma.orm.public.VerificationRequest.upsert({
        create: {
          activityAt: request.activityAt,
          applicantId: request.applicantId,
          city: request.city,
          companyName: request.companyName,
          completedAt: request.completedAt,
          duplicates: request.duplicates,
          industry: request.industry,
          institutionId: institution.id,
          kind: "registration",
          missing: request.missing,
          organizationType: request.organizationType,
          ownerId: request.ownerId,
          province: request.province,
          reference: request.reference,
          status: request.status,
          submittedAt: request.submittedAt,
          version: 2,
        },
        update: {
          activityAt: request.activityAt,
          applicantId: request.applicantId,
          city: request.city,
          companyName: request.companyName,
          completedAt: request.completedAt,
          duplicates: request.duplicates,
          industry: request.industry,
          missing: request.missing,
          organizationType: request.organizationType,
          ownerId: request.ownerId,
          province: request.province,
          status: request.status,
        },
        conflictOn: ["reference"],
      });

      await ensureVerificationEvent({
        action: "submit",
        actorId: request.applicantId,
        reference: request.reference,
        text: "Submitted registration details and supporting documents.",
      });
    })
  );

  const evidenceRules: readonly {
    name: string;
    instructions: string;
    organizationTypes: string;
    applicability: string;
    required: boolean;
    trackExpiry: boolean;
    alternatives: string;
    formats: string;
    maxKb: number;
    correctionInstructions: string;
    justification: string;
  }[] = [
    {
      name: "Mayor's Permit or Business Permit",
      instructions:
        "Upload the current year business permit issued by the city or municipal government.",
      organizationTypes: "Corporation, Partnership, Sole Proprietorship",
      applicability: "All registered companies",
      required: true,
      trackExpiry: true,
      alternatives: "DTI or SEC registration with official receipt",
      formats: "PDF,JPG,PNG",
      maxKb: 5120,
      correctionInstructions:
        "Upload a clear scan showing the permit number, validity dates, and business address.",
      justification:
        "Required to confirm the company can host supervised student training.",
    },
    {
      name: "Registration and Tax Identification",
      instructions:
        "Upload SEC or DTI registration and BIR Certificate of Registration.",
      organizationTypes: "Corporation, Partnership, Sole Proprietorship",
      applicability: "All registered companies",
      required: true,
      trackExpiry: false,
      alternatives: "Latest general information sheet",
      formats: "PDF,JPG,PNG",
      maxKb: 5120,
      correctionInstructions:
        "Make sure the registered name and address match the submitted company profile.",
      justification:
        "Required to verify the legal identity of the host company.",
    },
  ];

  const evidenceRuleList = await Promise.all(
    evidenceRules.map(
      async (rule) =>
        await prisma.orm.public.EvidenceRule.upsert({
          create: {
            actorId: admin.id,
            alternatives: rule.alternatives,
            applicability: rule.applicability,
            correctionInstructions: rule.correctionInstructions,
            formats: rule.formats,
            instructions: rule.instructions,
            institutionId: institution.id,
            justification: rule.justification,
            maxKb: rule.maxKb,
            name: rule.name,
            organizationTypes: rule.organizationTypes,
            required: rule.required,
            trackExpiry: rule.trackExpiry,
            version: 1,
          },
          update: {
            instructions: rule.instructions,
            justification: rule.justification,
          },
          conflictOn: ["institutionId", "name", "version"],
        })
    )
  );

  const [ruleForPermit, ruleForRegistration] = evidenceRuleList;

  if (ruleForPermit !== undefined && ruleForRegistration !== undefined) {
    const obligationSeeds = [
      {
        companySlug: "scenario-company",
        name: ruleForPermit.name,
        rule: ruleForPermit,
        expiry: day("2027-06-30"),
        submitted: day("2026-06-12"),
        pending: false,
        reference: "EV-PDSI-2026-001",
        status: "approved",
        image: "seed/scenario/evidence-primera-permit.jpg",
        corrections: 0,
      },
      {
        companySlug: "scenario-company",
        name: ruleForRegistration.name,
        rule: ruleForRegistration,
        expiry: null,
        submitted: day("2026-06-12"),
        pending: false,
        reference: "EV-PDSI-2026-002",
        status: "approved",
        image: "seed/scenario/evidence-primera-registration.jpg",
        corrections: 0,
      },
      {
        companySlug: "northstar-logistics",
        name: ruleForPermit.name,
        rule: ruleForPermit,
        expiry: day("2027-03-31"),
        submitted: day("2026-06-24"),
        pending: false,
        reference: "EV-NLFC-2026-001",
        status: "approved",
        image: "seed/scenario/evidence-northstar-permit.jpg",
        corrections: 0,
      },
      {
        companySlug: "northstar-logistics",
        name: ruleForRegistration.name,
        rule: ruleForRegistration,
        expiry: null,
        submitted: day("2026-06-24"),
        pending: false,
        reference: "EV-NLFC-2026-002",
        status: "approved",
        image: "seed/scenario/evidence-northstar-registration.jpg",
        corrections: 0,
      },
      {
        companySlug: "santos-cruz-associates",
        name: ruleForPermit.name,
        rule: ruleForPermit,
        expiry: day("2027-01-31"),
        submitted: day("2026-12-19"),
        pending: true,
        reference: "EV-SCCA-2026-001",
        status: "submitted",
        image: "seed/scenario/evidence-cpas-permit.jpg",
        corrections: 0,
      },
      {
        companySlug: "greenfield-foods",
        name: ruleForPermit.name,
        rule: ruleForPermit,
        expiry: day("2027-05-31"),
        submitted: day("2026-07-06"),
        pending: false,
        reference: "EV-GFMC-2026-001",
        status: "rejected",
        image: "seed/scenario/evidence-greenfield-permit.jpg",
        corrections: 1,
      },
    ];

    await Promise.all(
      obligationSeeds.map(async (item) => {
        const company = companyData(item.companySlug);

        const obligation = await prisma.orm.public.EvidenceObligation.upsert({
          create: {
            companyId: company.id,
            corrections: item.corrections,
            expiry: item.expiry,
            feedback:
              item.status === "rejected"
                ? "The attached permit copy is blurred. Upload a clear photo of the current permit."
                : null,
            name: item.name,
            pending: item.pending,
            reference: item.reference,
            required: true,
            ruleId: item.rule.id,
            submitted: item.submitted,
            version: 1,
          },
          update: {
            corrections: item.corrections,
            expiry: item.expiry,
            feedback:
              item.status === "rejected"
                ? "The attached permit copy is blurred. Upload a clear photo of the current permit."
                : null,
            pending: item.pending,
            reference: item.reference,
            submitted: item.submitted,
            version: 1,
          },
          conflictOn: ["companyId", "name"],
        });

        await prisma.orm.public.EvidenceVersion.upsert({
          create: {
            decidedAt:
              item.status === "submitted"
                ? null
                : timestamp("2026-07-12T04:00:00.000Z"),
            expiry: item.expiry,
            feedback:
              item.status === "rejected"
                ? "The attached permit copy is blurred. Upload a clear photo of the current permit."
                : null,
            image: item.image,
            obligationId: obligation.id,
            reference: item.reference,
            revision: 1,
            ruleId: item.rule.id,
            ruleVersion: 1,
            status: item.status,
            submittedAt: timestamp("2026-07-06T02:00:00.000Z"),
          },
          update: {
            image: item.image,
            status: item.status,
          },
          conflictOn: ["reference", "revision"],
        });
      })
    );
  }

  const requirementSlugs = [
    "resume",
    "moa",
    "scr",
    "endorsement-letter",
    "company-acceptance-form",
    "valid-ids",
    "com",
    "ledger",
    "weekly-accomplishment-report",
    "certificate-of-completion",
    "performance-evaluation-form",
    "narrative-report",
  ];

  const requirements = await prisma.orm.public.Requirement.where((r) =>
    r.slug.in(requirementSlugs)
  ).all();

  const requirementBySlug = new Map<string, (typeof requirements)[number]>(
    requirements.map((requirement) => [String(requirement.slug), requirement])
  );

  for (const slug of requirementSlugs) {
    if (!requirementBySlug.has(slug)) {
      throw new Error(`Scenario requirement missing: ${slug}`);
    }
  }

  await Promise.all(
    requirementSlugs.map(async (slug) => {
      const requirement = requirementBySlug.get(slug);

      if (requirement === undefined) {
        return;
      }

      const file = await upsertFile({
        filename: `${requirement.name.replaceAll(/[^A-Za-z0-9]+/gu, "-")}-Template.pdf`,
        slug: `scenario-template-${slug}`,
        uploadedById: admin.id,
      });

      await prisma.orm.public.RequirementTemplate.upsert({
        create: {
          fileId: file.id,
          requirementId: requirement.id,
          slug: `scenario-template-${slug}-v1`,
          uploadedById: admin.id,
          versionNo: 1,
        },
        update: {
          fileId: file.id,
          uploadedById: admin.id,
          slug: `scenario-template-${slug}-v1`,
        },
        conflictOn: ["requirementId", "versionNo"],
      });
    })
  );

  const moaFile = await upsertFile({
    filename: "LCC-Primera-Digital-MOA-2026-2027.pdf",
    slug: "scenario-moa-primera",
    uploadedById: admin.id,
  });

  const extraPostingGroups = [
    {
      companySlug: "scenario-company",
      createdById: employer1.id,
      description:
        "Join the team behind business software, reporting, and cloud support for retail and logistics clients in Central Luzon.",
      responsibilities:
        "Complete assigned tasks with the team supervisor.\nDocument progress and raise blockers early.",
      qualifications:
        "BSIS, BSA, or BSAIS fourth-year student.\nComfortable with spreadsheets and clear written communication.\nAvailable for onsite work in Bocaue on weekdays.",
      location: "2F St. Martin Building, MacArthur Highway, Bocaue, Bulacan",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      programs: ["bsis", "bsa", "bsais"] as const,
      preferredSkills: ["documentation", "team-coordination"] as const,
      roles: [
        [
          "Junior Data Analyst Intern",
          "Data Operations and Reporting",
          "validate branch data and prepare weekly dashboards",
          "data-analysis",
        ],
        [
          "Quality Assurance Assistant Intern",
          "Product Quality",
          "test releases and write clear defect reports",
          "quality-checks",
        ],
        [
          "Business Intelligence Intern",
          "Data Operations and Reporting",
          "build summary reports and document reporting metrics",
          "reporting",
        ],
        [
          "Cloud Operations Intern",
          "Cloud Operations",
          "assist with deployment checklists and service monitoring",
          "technical-support",
        ],
        [
          "IT Support Intern",
          "Client Support",
          "triage support tickets and document fixes",
          "technical-support",
        ],
        [
          "Software Documentation Intern",
          "Product Quality",
          "write release notes and user guides",
          "documentation",
        ],
        [
          "UX Research Intern",
          "Product Design",
          "prepare interview notes and usability summaries",
          "presentation",
        ],
        [
          "Reporting Analyst Intern",
          "Data Operations and Reporting",
          "maintain weekly reporting packs for retail clients",
          "spreadsheet-tools",
        ],
        [
          "Database Assistant Intern",
          "Data Operations and Reporting",
          "check records and prepare simple queries",
          "database-basics",
        ],
        [
          "Client Operations Intern",
          "Client Support",
          "coordinate onboarding tasks and client updates",
          "communication",
        ],
        [
          "Product Operations Intern",
          "Product Quality",
          "track release schedules and team actions",
          "scheduling",
        ],
        [
          "Data Quality Intern",
          "Data Operations and Reporting",
          "review duplicate and missing entries",
          "quality-checks",
        ],
        [
          "Automation Assistant Intern",
          "Cloud Operations",
          "document workflow steps and test scripts",
          "process-improvement",
        ],
        [
          "Junior Frontend Intern",
          "Product Design",
          "assemble interface components from approved designs",
          "technical-support",
        ],
        [
          "Records and Reporting Intern",
          "Client Support",
          "organize project files and prepare summaries",
          "records-management",
        ],
        [
          "IT Inventory Intern",
          "Cloud Operations",
          "track equipment and update inventory records",
          "records-management",
        ],
      ] as const,
    },
    {
      companySlug: "northstar-logistics",
      createdById: employer2.id,
      description:
        "Learn dispatch coordination, shipment tracking, and warehouse documentation across Central Luzon freight routes.",
      responsibilities:
        "Support daily route and warehouse tasks with the operations team.\nRecord updates accurately in the team tracker.",
      qualifications:
        "BSBA, BSAIS, or BSIS fourth-year student.\nComfortable coordinating schedules and checking records.\nAvailable for onsite work in Marilao on weekdays.",
      location: "Km. 34 MacArthur Highway, Marilao, Bulacan",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      programs: ["bsba", "bsais", "bsis"] as const,
      preferredSkills: ["scheduling", "records-management"] as const,
      roles: [
        [
          "Logistics Operations Intern",
          "Dispatch and Operations",
          "coordinate daily dispatch tasks and route records",
          "scheduling",
        ],
        [
          "Dispatch Coordination Intern",
          "Dispatch and Operations",
          "check delivery manifests and update dispatch boards",
          "team-coordination",
        ],
        [
          "Warehouse Records Intern",
          "Warehouse Administration",
          "organize warehouse files and record stock movements",
          "records-management",
        ],
        [
          "Fleet Scheduling Intern",
          "Fleet Operations",
          "prepare vehicle schedules and route assignments",
          "scheduling",
        ],
        [
          "Supply Chain Analyst Intern",
          "Operations Planning",
          "summarize shipment data and delivery exceptions",
          "data-analysis",
        ],
        [
          "Shipment Documentation Intern",
          "Freight Documentation",
          "prepare proof-of-delivery packets and receipts",
          "documentation",
        ],
        [
          "Inventory Control Intern",
          "Warehouse Administration",
          "check stock counts and update inventory sheets",
          "spreadsheet-tools",
        ],
        [
          "Route Planning Intern",
          "Fleet Operations",
          "review route coverage and suggest process improvements",
          "process-improvement",
        ],
        [
          "Procurement Assistant Intern",
          "Procurement",
          "follow up supplier documents and internal requests",
          "communication",
        ],
        [
          "Distribution Support Intern",
          "Dispatch and Operations",
          "coordinate handoffs between warehouse and delivery teams",
          "team-coordination",
        ],
        [
          "Freight Billing Intern",
          "Finance Operations",
          "match delivery records with billing summaries",
          "spreadsheet-tools",
        ],
        [
          "Transport Compliance Intern",
          "Compliance and Safety",
          "organize permits and vehicle compliance records",
          "records-management",
        ],
        [
          "Customer Service Intern",
          "Client Care",
          "answer routine delivery status inquiries",
          "customer-service",
        ],
        [
          "Operations Reporting Intern",
          "Operations Planning",
          "prepare weekly operations summaries",
          "reporting",
        ],
        [
          "Delivery Coordination Intern",
          "Dispatch and Operations",
          "track active deliveries and update clients",
          "scheduling",
        ],
        [
          "Logistics Quality Intern",
          "Compliance and Safety",
          "check dispatch documents for completeness",
          "quality-checks",
        ],
      ] as const,
    },
    {
      companySlug: "bulacan-medical-center",
      createdById: employer3.id,
      description:
        "Support patient records, clinic operations, and community health programs at our Bocaue medical center.",
      responsibilities:
        "Help the assigned unit with daily records and patient-facing tasks.\nProtect confidential information and follow unit procedures.",
      qualifications:
        "BSIS or BSAIS fourth-year student.\nCareful with confidential patient records and accurate details.\nAvailable for onsite work in Bocaue on weekdays.",
      location: "45 Rizal Street, Barangay Poblacion, Bocaue, Bulacan",
      schedule: "Monday to Friday, 7:30 AM to 4:30 PM",
      programs: ["bsis", "bsais"] as const,
      preferredSkills: ["records-management", "documentation"] as const,
      roles: [
        [
          "Health Information Systems Intern",
          "Medical Records and Health Information",
          "encode and check patient record summaries",
          "patient-records",
        ],
        [
          "Medical Records Intern",
          "Medical Records and Health Information",
          "organize and file patient records",
          "records-management",
        ],
        [
          "Patient Services Intern",
          "Patient Experience",
          "assist patients with routine inquiries and directions",
          "customer-service",
        ],
        [
          "Health Data Analyst Intern",
          "Medical Records and Health Information",
          "prepare weekly census and service summaries",
          "data-analysis",
        ],
        [
          "Clinic Operations Intern",
          "Outpatient Operations",
          "coordinate clinic schedules and daily queues",
          "scheduling",
        ],
        [
          "Community Health Program Intern",
          "Community Health",
          "support health program logistics and outreach",
          "communication",
        ],
        [
          "Billing and Claims Intern",
          "Finance and Billing",
          "check billing summaries and document supporting forms",
          "spreadsheet-tools",
        ],
        [
          "Medical Coding Intern",
          "Medical Records and Health Information",
          "review coding worksheets for completeness",
          "quality-checks",
        ],
        [
          "Records Quality Intern",
          "Medical Records and Health Information",
          "check scanned forms for missing details",
          "quality-checks",
        ],
        [
          "Front Desk Operations Intern",
          "Patient Experience",
          "help with patient registration and front desk records",
          "customer-service",
        ],
        [
          "Pharmacy Inventory Intern",
          "Pharmacy Services",
          "track stock cards and expiry monitoring sheets",
          "records-management",
        ],
        [
          "Diagnostic Services Intern",
          "Diagnostic Services",
          "coordinate diagnostic appointment schedules",
          "scheduling",
        ],
        [
          "Nutrition Program Intern",
          "Community Health",
          "prepare program attendance and activity summaries",
          "reporting",
        ],
        [
          "Health Communications Intern",
          "Community Health",
          "prepare clear health information materials",
          "presentation",
        ],
        [
          "Patient Scheduling Intern",
          "Patient Experience",
          "assist with appointment scheduling and reminders",
          "scheduling",
        ],
        [
          "Clinical Documentation Intern",
          "Medical Records and Health Information",
          "format and encode clinical documentation records",
          "documentation",
        ],
      ] as const,
    },
  ] as const;

  const extraDeadlines = [
    "2027-01-18",
    "2027-01-25",
    "2027-02-01",
    "2027-02-08",
    "2027-02-15",
    "2027-02-22",
    "2027-03-01",
    "2027-03-15",
  ] as const;

  const extraPublishedAt = [
    "2026-07-08T02:00:00.000Z",
    "2026-08-12T02:00:00.000Z",
    "2026-09-05T02:00:00.000Z",
    "2026-10-03T02:00:00.000Z",
    "2026-11-04T02:00:00.000Z",
    "2026-12-02T02:00:00.000Z",
  ] as const;

  const extraPostingSeeds = extraPostingGroups.flatMap((group, groupIndex) =>
    group.roles.map(([title, department, focus, skill], roleIndex) => {
      const index = extraPostingGroups
        .slice(0, groupIndex)
        .reduce((total, entry) => total + entry.roles.length, roleIndex);

      const deadlineKey =
        extraDeadlines[index % extraDeadlines.length] ?? "2027-03-15";

      const deadlineDate = date(deadlineKey);
      const deadline = deadlineKey;

      let allowanceCategory:
        | "to_be_discussed"
        | "with_allowance"
        | "without_allowance" = "with_allowance";

      if (index % 7 === 0) {
        allowanceCategory = "without_allowance";
      } else if (index % 9 === 0) {
        allowanceCategory = "to_be_discussed";
      }

      return {
        slug: `scenario-posting-extra-${String(index + 1).padStart(2, "0")}`,
        companySlug: group.companySlug,
        createdById: group.createdById,
        positionTitle: title,
        description: `${group.description} This role focuses on ${focus}.`,
        responsibilities: `${group.responsibilities}\nSupport the team with ${focus}.`,
        qualifications: group.qualifications,
        location: group.location,
        schedule: group.schedule,
        department,
        allowanceCategory,
        allowanceCentavos:
          allowanceCategory === "with_allowance"
            ? BigInt(120_000 + (index % 6) * 20_000)
            : null,
        availableSlots: (index % 5) + 1,
        deadline,
        expectedStartDate: new Date(deadlineDate.getTime() + 12 * 86_400_000)
          .toISOString()
          .slice(0, 10),
        status: "published" as const,
        reviewerId: auditor.id,
        publishedAt: timestamp(
          extraPublishedAt[index % extraPublishedAt.length] ??
            "2026-12-02T02:00:00.000Z"
        ),
        reviewReason: null,
        programs: group.programs,
        skills: [
          [skill, "required"],
          ...group.preferredSkills.map(
            (preferred) => [preferred, "preferred"] as const
          ),
        ] as const,
      };
    })
  );

  const postingSeeds = [
    {
      slug: "scenario-posting",
      companySlug: "scenario-company",
      createdById: employer1.id,
      positionTitle: "Junior Data Analyst Intern",
      description:
        "Join the Data Operations team to clean, validate, and report on sales and service data across our Bulacan branches. The intern will work closely with the operations supervisor and senior analyst on weekly dashboards and process documentation.",
      responsibilities:
        "Validate branch sales and collection records in Excel.\nPrepare weekly dashboards and summary charts.\nCheck data for duplicate or missing entries.\nDocument reporting steps for the operations team.",
      qualifications:
        "BSIS, BSA, or BSAIS fourth-year student.\nComfortable with spreadsheets and basic formulas.\nCan work onsite on weekdays.\nGood written communication and attention to detail.",
      location: "2F St. Martin Building, MacArthur Highway, Bocaue, Bulacan",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      department: "Data Operations and Reporting",
      allowanceCategory: "with_allowance" as const,
      allowanceCentavos: 200_000n,
      availableSlots: 5,
      deadline: day("2027-01-31"),
      expectedStartDate: day("2027-02-01"),
      status: "published" as const,
      reviewerId: auditor.id,
      publishedAt: timestamp("2026-06-20T02:00:00.000Z"),
      reviewReason: null,
      programs: [bsis.slug, bsa.slug, bsais.slug],
      skills: [
        ["data-analysis", "required"],
        ["spreadsheet-tools", "required"],
        ["database-basics", "required"],
        ["reporting", "preferred"],
        ["documentation", "preferred"],
      ] as const,
    },
    {
      slug: "scenario-posting-qa",
      companySlug: "scenario-company",
      createdById: employer1.id,
      positionTitle: "Quality Assurance Assistant Intern",
      description:
        "Support the product team by checking software releases and documenting defects before client deployment. The intern will follow test checklists and coordinate with developers on reproduction steps.",
      responsibilities:
        "Run manual test cases for web releases.\nRecord defects with screenshots and clear steps.\nCheck release checklists and client data samples.\nAttend short daily stand-up meetings.",
      qualifications:
        "BSIS fourth-year student.\nBasic understanding of web applications.\nPatient and careful in following test steps.\nCan write clear defect reports.",
      location: "2F St. Martin Building, MacArthur Highway, Bocaue, Bulacan",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      department: "Product Quality",
      allowanceCategory: "with_allowance" as const,
      allowanceCentavos: 180_000n,
      availableSlots: 3,
      deadline: day("2027-01-15"),
      expectedStartDate: day("2027-01-18"),
      status: "published" as const,
      reviewerId: auditor.id,
      publishedAt: timestamp("2026-10-15T02:00:00.000Z"),
      reviewReason: null,
      programs: [bsis.slug],
      skills: [
        ["quality-checks", "required"],
        ["documentation", "required"],
        ["technical-support", "preferred"],
        ["team-coordination", "preferred"],
      ] as const,
    },
    {
      slug: "scenario-posting-people-ops",
      companySlug: "scenario-company",
      createdById: employer1.id,
      positionTitle: "People Operations Assistant Intern",
      description:
        "Assist the HR team with onboarding packets, attendance summaries, and employee records for three branch offices.",
      responsibilities:
        "Prepare onboarding folders for new employees.\nEncode attendance and leave summaries.\nFile signed employment documents.\nAnswer routine employee inquiries at the front desk.",
      qualifications:
        "BSBA or BSIS fourth-year student.\nComfortable handling confidential records.\nOrganized and punctual.\nBasic spreadsheet skills.",
      location: "2F St. Martin Building, MacArthur Highway, Bocaue, Bulacan",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      department: "People Operations",
      allowanceCategory: "without_allowance" as const,
      allowanceCentavos: null,
      availableSlots: 2,
      deadline: day("2027-02-15"),
      expectedStartDate: day("2027-02-16"),
      status: "pending_review" as const,
      reviewerId: null,
      publishedAt: null,
      reviewReason: null,
      programs: [bsba.slug, bsis.slug],
      skills: [
        ["records-management", "required"],
        ["communication", "preferred"],
        ["spreadsheet-tools", "preferred"],
      ] as const,
    },
    {
      slug: "scenario-posting-logistics",
      companySlug: "northstar-logistics",
      createdById: employer2.id,
      positionTitle: "Logistics Operations Intern",
      description:
        "Learn dispatch coordination, shipment tracking, and warehouse documentation in a provincial freight operation serving Central Luzon routes.",
      responsibilities:
        "Check delivery manifests against dispatch records.\nUpdate the shipment tracker and route board.\nPrepare the daily load summary.\nOrganize proof-of-delivery receipts.",
      qualifications:
        "BSBA, BSAIS, or BSIS fourth-year student.\nCan work onsite in Marilao.\nGood coordination and phone communication skills.\nBasic spreadsheet knowledge.",
      location: "Km. 34 MacArthur Highway, Marilao, Bulacan",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      department: "Dispatch and Operations",
      allowanceCategory: "with_allowance" as const,
      allowanceCentavos: 150_000n,
      availableSlots: 4,
      deadline: day("2027-01-20"),
      expectedStartDate: day("2027-01-25"),
      status: "published" as const,
      reviewerId: auditor.id,
      publishedAt: timestamp("2026-09-01T02:00:00.000Z"),
      reviewReason: null,
      programs: [bsba.slug, bsais.slug, bsis.slug],
      skills: [
        ["scheduling", "required"],
        ["records-management", "required"],
        ["team-coordination", "required"],
        ["spreadsheet-tools", "preferred"],
        ["process-improvement", "preferred"],
      ] as const,
    },
    {
      slug: "scenario-posting-health-info",
      companySlug: "bulacan-medical-center",
      createdById: employer3.id,
      positionTitle: "Health Information Systems Intern",
      description:
        "Support the medical records office with patient record encoding, document quality checks, and weekly census summaries.",
      responsibilities:
        "Encode admission and discharge summaries.\nCheck scanned forms for complete patient details.\nPrepare daily census summaries.\nHelp organize and archive patient folders.",
      qualifications:
        "BSIS or BSAIS fourth-year student.\nUnderstands confidentiality of patient records.\nCareful in checking names, dates, and record numbers.\nCan work onsite on weekdays.",
      location: "45 Rizal Street, Barangay Poblacion, Bocaue, Bulacan",
      schedule: "Monday to Friday, 7:30 AM to 4:30 PM",
      department: "Medical Records and Health Information",
      allowanceCategory: "to_be_discussed" as const,
      allowanceCentavos: null,
      availableSlots: 3,
      deadline: day("2027-01-25"),
      expectedStartDate: day("2027-02-01"),
      status: "published" as const,
      reviewerId: auditor.id,
      publishedAt: timestamp("2026-09-10T02:00:00.000Z"),
      reviewReason: null,
      programs: [bsis.slug, bsais.slug],
      skills: [
        ["patient-records", "required"],
        ["documentation", "required"],
        ["records-management", "required"],
        ["quality-checks", "preferred"],
        ["database-basics", "preferred"],
      ] as const,
    },
    {
      slug: "scenario-posting-accounting",
      companySlug: "santos-cruz-associates",
      createdById: employer4.id,
      positionTitle: "Accounting Intern",
      description:
        "Assist the firm with bookkeeping, bank reconciliation, and quarterly tax filing preparation for small business clients.",
      responsibilities:
        "Encode client receipts and disbursement vouchers.\nHelp prepare bank reconciliation schedules.\nOrganize supporting tax documents.\nFollow up with clients on missing receipts.",
      qualifications:
        "BSA, BSAIS, or BSAT fourth-year student.\nFamiliar with basic accounting entries.\nCan work onsite in Bocaue.\nCareful with confidential financial records.",
      location: "8 Mabini Street, Barangay Sulucan, Bocaue, Bulacan",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      department: "Audit and Tax Services",
      allowanceCategory: "with_allowance" as const,
      allowanceCentavos: 120_000n,
      availableSlots: 2,
      deadline: day("2027-02-10"),
      expectedStartDate: day("2027-02-15"),
      status: "pending_review" as const,
      reviewerId: null,
      publishedAt: null,
      reviewReason: null,
      programs: [bsa.slug, bsais.slug],
      skills: [
        ["bookkeeping", "required"],
        ["spreadsheet-tools", "required"],
        ["quality-checks", "preferred"],
      ] as const,
    },
    {
      slug: "scenario-posting-production",
      companySlug: "greenfield-foods",
      createdById: employer5.id,
      positionTitle: "Production Planning Intern",
      description:
        "Support the production planner with daily output encoding, raw material tracking, and dispatch schedules.",
      responsibilities:
        "Encode production output per shift.\nMonitor raw material stock levels.\nPrepare dispatch schedules for finished goods.",
      qualifications:
        "BSBA or BSIS fourth-year student.\nAvailable for onsite work in Bocaue.",
      location: "Km. 38 North Luzon Expressway, Bocaue, Bulacan",
      schedule: "",
      department: "Production Planning",
      allowanceCategory: "to_be_discussed" as const,
      allowanceCentavos: null,
      availableSlots: 2,
      deadline: day("2027-02-15"),
      expectedStartDate: day("2027-02-16"),
      status: "needs_revision" as const,
      reviewerId: auditor.id,
      publishedAt: null,
      reviewReason:
        "Please add the weekday schedule and clarify the allowance arrangement.",
      programs: [bsba.slug, bsis.slug],
      skills: [
        ["spreadsheet-tools", "required"],
        ["scheduling", "preferred"],
      ] as const,
    },
    ...extraPostingSeeds,
  ];

  log("Scenario: companies seeded. Seeding postings.");

  const postings = new Map<
    string,
    Awaited<ReturnType<typeof prisma.orm.public.Posting.upsert>>
  >();

  await Promise.all(
    postingSeeds.map(async (seed) => {
      const company = companyData(seed.companySlug);

      const posting = await prisma.orm.public.Posting.upsert({
        create: {
          allowanceCategory: seed.allowanceCategory,
          allowanceCentavos: seed.allowanceCentavos,
          allowReapply: true,
          applicationRequirements: json([
            {
              key: "resume",
              label: "Resume",
              instructions: "Upload your latest resume.",
            },
            {
              key: "endorsement",
              label: "Endorsement letter",
              instructions: "Upload the signed endorsement from your adviser.",
            },
          ]),
          archivedAt: null,
          availableSlots: seed.availableSlots,
          branchBased: false,
          companyId: company.id,
          createdAt: timestamp("2026-06-15T02:00:00.000Z"),
          createdById: seed.createdById,
          currentVersionNo: 1,
          deadline: seed.deadline,
          department: seed.department,
          description: seed.description,
          eligibleAllPrograms: false,
          expectedStartDate: seed.expectedStartDate,
          location: seed.location,
          positionTitle: seed.positionTitle,
          publishedAt: seed.publishedAt,
          qualifications: seed.qualifications,
          recordVersion: 1,
          responsibilities: seed.responsibilities,
          reviewReason: seed.reviewReason,
          reviewerId: seed.reviewerId,
          schedule: seed.schedule.length > 0 ? seed.schedule : null,
          slug: seed.slug,
          status: seed.status,
          workArrangement: "onsite",
        },
        update: {
          allowanceCategory: seed.allowanceCategory,
          allowanceCentavos: seed.allowanceCentavos,
          availableSlots: seed.availableSlots,
          companyId: company.id,
          createdById: seed.createdById,
          deadline: seed.deadline,
          department: seed.department,
          description: seed.description,
          expectedStartDate: seed.expectedStartDate,
          location: seed.location,
          positionTitle: seed.positionTitle,
          publishedAt: seed.publishedAt,
          qualifications: seed.qualifications,
          responsibilities: seed.responsibilities,
          reviewReason: seed.reviewReason,
          reviewerId: seed.reviewerId,
          schedule: seed.schedule.length > 0 ? seed.schedule : null,
          status: seed.status,
          workArrangement: "onsite",
        },
        conflictOn: ["slug"],
      });

      postings.set(seed.slug, posting);

      await Effect.runPromise(
        Effect.forEach(
          seed.programs,
          (programSlug) =>
            Effect.promise(async () => {
              const program = programBySlug.get(programSlug);

              if (program === undefined) {
                throw new Error(`Posting program missing: ${programSlug}`);
              }

              await prisma.orm.public.PostingProgram.upsert({
                create: { postingId: posting.id, programId: program.id },
                update: {},
                conflictOn: ["postingId", "programId"],
              });
            }),
          { concurrency: 1 }
        )
      );

      await Effect.runPromise(
        Effect.forEach(
          seed.skills,
          ([skillSlug, skillType]) =>
            Effect.promise(async () => {
              const skill = skillBySlug.get(skillSlug);

              if (skill === undefined) {
                throw new Error(`Posting skill missing: ${skillSlug}`);
              }

              await prisma.orm.public.PostingSkill.upsert({
                create: { postingId: posting.id, skillId: skill.id, skillType },
                update: { skillType },
                conflictOn: ["postingId", "skillId"],
              });
            }),
          { concurrency: 1 }
        )
      );
    })
  );

  log("Scenario: postings seeded. Seeding enrollments and applications.");

  const postingData = (slug: string) => {
    const posting = postings.get(slug);

    if (posting === undefined) {
      throw new Error(`Scenario posting missing: ${slug}`);
    }

    return posting;
  };

  await Promise.all(
    studentUsers.map(async (entry) => {
      await prisma.orm.public.Enrollment.upsert({
        create: {
          programId: bsis.id,
          sectionId: section.id,
          slug: `scenario-enrollment-${entry.user.slug}`,
          status: "enrolled",
          studentId: entry.user.id,
          termId: term.id,
          yearLevel: 4,
        },
        update: {
          programId: bsis.id,
          sectionId: section.id,
          status: "enrolled",
          yearLevel: 4,
        },
        conflictOn: ["studentId", "termId"],
      });
    })
  );

  const enrollmentRows = await prisma.orm.public.Enrollment.where({
    termId: term.id,
  })
    .where((e) => e.studentId.in(studentUsers.map((entry) => entry.user.id)))
    .all();

  const enrollments = new Map(
    enrollmentRows.map((enrollment) => [enrollment.studentId, enrollment])
  );

  await prisma.orm.public.AdviserAssignment.upsert({
    create: {
      adviserId: adviser.id,
      assignedById: admin.id,
      programId: bsis.id,
      sectionId: section.id,
      slug: "scenario-adviser-assignment",
      status: "active",
      termId: term.id,
      yearLevel: 4,
    },
    update: {
      adviserId: adviser.id,
      programId: bsis.id,
      sectionId: section.id,
      status: "active",
      termId: term.id,
      yearLevel: 4,
    },
    conflictOn: ["slug"],
  });

  const enrollmentOf = (studentId: bigint) => {
    const enrollment = enrollments.get(studentId);

    if (enrollment === undefined) {
      throw new Error("Scenario enrollment missing.");
    }

    return enrollment;
  };

  const applicationSeeds: readonly {
    slug: string;
    studentId: bigint;
    postingSlug: string;
    status:
      | "submitted"
      | "under_review"
      | "shortlisted"
      | "offer_accepted"
      | "rejected"
      | "withdrawn";
    coverNote: string;
    appliedAt: Date;
    decidedById?: bigint;
    decidedAt?: Date;
    rejectionReason?: string;
    withdrawalReason?: string;
  }[] = [
    {
      slug: "scenario-application-maria-data",
      studentId: student1.id,
      postingSlug: "scenario-posting",
      status: "offer_accepted",
      coverNote:
        "I am a fourth-year BSIS student with experience in spreadsheet reporting and data validation. I would like to complete my internship in your Data Operations team and contribute to accurate branch reporting.",
      appliedAt: timestamp("2026-09-28T02:15:00.000Z"),
      decidedById: employer1.id,
      decidedAt: timestamp("2026-10-07T03:00:00.000Z"),
    },
    {
      slug: "scenario-application-maria-qa",
      studentId: student1.id,
      postingSlug: "scenario-posting-qa",
      status: "rejected",
      coverNote:
        "I am interested in the QA Assistant Intern role and have completed several software testing exercises in my systems analysis course.",
      appliedAt: timestamp("2026-10-18T04:00:00.000Z"),
      decidedById: employer1.id,
      decidedAt: timestamp("2026-10-25T02:00:00.000Z"),
      rejectionReason:
        "We have filled the available slots with candidates who can start earlier. Thank you for applying.",
    },
    {
      slug: "scenario-application-juan-data",
      studentId: student2.id,
      postingSlug: "scenario-posting",
      status: "shortlisted",
      coverNote:
        "I am a BSIS student interested in data quality and reporting work. I can work onsite and have completed basic database and spreadsheet projects.",
      appliedAt: timestamp("2026-08-24T03:00:00.000Z"),
      decidedById: employer1.id,
      decidedAt: timestamp("2026-09-02T02:30:00.000Z"),
    },
    {
      slug: "scenario-application-juan-logistics",
      studentId: student2.id,
      postingSlug: "scenario-posting-logistics",
      status: "offer_accepted",
      coverNote:
        "I am interested in logistics coordination and dispatch documentation. I have experience tracking inventory and preparing reports for school projects.",
      appliedAt: timestamp("2026-09-10T02:00:00.000Z"),
      decidedById: employer2.id,
      decidedAt: timestamp("2026-09-25T03:00:00.000Z"),
    },
    {
      slug: "scenario-application-beatrice-health",
      studentId: student3.id,
      postingSlug: "scenario-posting-health-info",
      status: "offer_accepted",
      coverNote:
        "I am a fourth-year BSIS student interested in health information systems. I understand the importance of confidentiality and accurate record keeping.",
      appliedAt: timestamp("2026-10-01T01:30:00.000Z"),
      decidedById: employer3.id,
      decidedAt: timestamp("2026-10-15T03:00:00.000Z"),
    },
    {
      slug: "scenario-application-carlos-logistics",
      studentId: student4.id,
      postingSlug: "scenario-posting-logistics",
      status: "offer_accepted",
      coverNote:
        "I have experience with inventory counts and dispatch records from our family business. I want to learn warehouse and route coordination in a structured office.",
      appliedAt: timestamp("2026-05-10T02:00:00.000Z"),
      decidedById: employer2.id,
      decidedAt: timestamp("2026-05-20T02:30:00.000Z"),
    },
    {
      slug: "scenario-application-student5-data",
      studentId: student5.id,
      postingSlug: "scenario-posting",
      status: "submitted",
      coverNote:
        "I am interested in the Junior Data Analyst Intern position and would like to apply my records management and spreadsheet skills in your team.",
      appliedAt: timestamp("2026-12-15T02:00:00.000Z"),
    },
    {
      slug: "scenario-application-student5-data-qa",
      studentId: student5.id,
      postingSlug: "scenario-posting-qa",
      status: "under_review",
      coverNote:
        "I would like to be considered for the QA Assistant Intern role. I am careful with checklists and can document steps clearly.",
      appliedAt: timestamp("2026-12-09T03:00:00.000Z"),
    },
    {
      slug: "scenario-application-student6-data",
      studentId: student6.id,
      postingSlug: "scenario-posting",
      status: "rejected",
      coverNote:
        "I am applying for the Junior Data Analyst Intern role. I have experience preparing reports for our school organization.",
      appliedAt: timestamp("2026-11-20T03:00:00.000Z"),
      decidedById: employer1.id,
      decidedAt: timestamp("2026-11-28T02:00:00.000Z"),
      rejectionReason:
        "We are prioritizing applicants with stronger spreadsheet and data validation experience for this intake.",
    },
    {
      slug: "scenario-application-student6-qa",
      studentId: student6.id,
      postingSlug: "scenario-posting-qa",
      status: "under_review",
      coverNote:
        "I am interested in software quality assurance and have completed basic web development and testing exercises.",
      appliedAt: timestamp("2026-12-08T02:00:00.000Z"),
    },
  ];

  const applications = new Map<
    string,
    Awaited<ReturnType<typeof prisma.orm.public.Application.upsert>>
  >();

  await Promise.all(
    applicationSeeds.map(async (seed) => {
      const posting = postingData(seed.postingSlug);
      const enrollment = enrollmentOf(seed.studentId);
      const resumeFileId = resumeFiles.get(seed.studentId);
      const endorsementFileId = endorsements.get(seed.studentId);

      if (resumeFileId === undefined || endorsementFileId === undefined) {
        throw new Error("Scenario application document missing.");
      }

      const application = await prisma.orm.public.Application.upsert({
        create: {
          acknowledgedAt: new Date(seed.appliedAt.getTime() - 60_000),
          acknowledgmentText:
            "I confirm that the information I provided is accurate and I accept the internship application terms.",
          acknowledgmentVersion: "1.0",
          appliedAt: seed.appliedAt,
          coverNote: seed.coverNote,
          createdAt: seed.appliedAt,
          decidedAt: seed.decidedAt ?? null,
          decidedById: seed.decidedById ?? null,
          endorsementFileId,
          enrollmentId: enrollment.id,
          postingId: posting.id,
          recordVersion:
            seed.status === "submitted" || seed.status === "under_review"
              ? 1
              : 2,
          rejectionReason: seed.rejectionReason ?? null,
          resumeFileId,
          slug: seed.slug,
          status: seed.status,
          studentId: seed.studentId,
          updatedAt: seed.decidedAt ?? seed.appliedAt,
          withdrawalReason: seed.withdrawalReason ?? null,
          withdrawnAt:
            seed.status === "withdrawn"
              ? (seed.decidedAt ?? seed.appliedAt)
              : null,
        },
        update: {
          acknowledgedAt: new Date(seed.appliedAt.getTime() - 60_000),
          acknowledgmentText:
            "I confirm that the information I provided is accurate and I accept the internship application terms.",
          acknowledgmentVersion: "1.0",
          appliedAt: seed.appliedAt,
          coverNote: seed.coverNote,
          decidedAt: seed.decidedAt ?? null,
          decidedById: seed.decidedById ?? null,
          endorsementFileId,
          enrollmentId: enrollment.id,
          postingId: posting.id,
          rejectionReason: seed.rejectionReason ?? null,
          resumeFileId,
          status: seed.status,
          studentId: seed.studentId,
          withdrawalReason: seed.withdrawalReason ?? null,
          withdrawnAt:
            seed.status === "withdrawn"
              ? (seed.decidedAt ?? seed.appliedAt)
              : null,
        },
        conflictOn: ["slug"],
      });

      applications.set(seed.slug, application);
    })
  );

  const applicationData = (slug: string) => {
    const application = applications.get(slug);

    if (application === undefined) {
      throw new Error(`Scenario application missing: ${slug}`);
    }

    return application;
  };

  const offerFileMaria = await upsertFile({
    filename: "Primera-Digital-Offer-Maria-Santos.pdf",
    slug: "scenario-offer-pdf-maria",
    uploadedById: employer1.id,
  });

  await prisma.orm.public.Offer.upsert({
    create: {
      acceptedBranchId: null,
      applicationId: applicationData("scenario-application-maria-data").id,
      companyPdfFileId: offerFileMaria.id,
      createdAt: timestamp("2026-10-05T02:00:00.000Z"),
      expiresAt: timestamp("2026-10-12T09:00:00.000Z"),
      offeredById: employer1.id,
      respondedAt: timestamp("2026-10-07T03:00:00.000Z"),
      senderNote:
        "We are pleased to offer you the Junior Data Analyst Intern position. Please confirm your acceptance before the deadline so we can prepare your onboarding schedule.",
      slug: "scenario-offer-maria",
      status: "accepted",
      updatedAt: timestamp("2026-10-07T03:00:00.000Z"),
      versionNo: 1,
    },
    update: {
      applicationId: applicationData("scenario-application-maria-data").id,
      companyPdfFileId: offerFileMaria.id,
      expiresAt: timestamp("2026-10-12T09:00:00.000Z"),
      offeredById: employer1.id,
      respondedAt: timestamp("2026-10-07T03:00:00.000Z"),
      senderNote:
        "We are pleased to offer you the Junior Data Analyst Intern position. Please confirm your acceptance before the deadline so we can prepare your onboarding schedule.",
      status: "accepted",
    },
    conflictOn: ["slug"],
  });

  const offerFileJuan = await upsertFile({
    filename: "Northstar-Offer-Juan-Dela-Cruz.pdf",
    slug: "scenario-offer-pdf-juan",
    uploadedById: employer2.id,
  });

  const juanOffer = await prisma.orm.public.Offer.upsert({
    create: {
      applicationId: applicationData("scenario-application-juan-logistics").id,
      companyPdfFileId: offerFileJuan.id,
      createdAt: timestamp("2026-12-20T02:00:00.000Z"),
      expiresAt: timestamp("2027-01-08T09:00:00.000Z"),
      offeredById: employer2.id,
      senderNote:
        "We are pleased to offer you the Logistics Operations Intern position at our Marilao office. Please review the terms and respond before the deadline.",
      slug: "scenario-offer-juan",
      status: "pending",
      versionNo: 1,
    },
    update: {
      applicationId: applicationData("scenario-application-juan-logistics").id,
      companyPdfFileId: offerFileJuan.id,
      expiresAt: timestamp("2027-01-08T09:00:00.000Z"),
      offeredById: employer2.id,
      senderNote:
        "We are pleased to offer you the Logistics Operations Intern position at our Marilao office. Please review the terms and respond before the deadline.",
      status: "pending",
    },
    conflictOn: ["slug"],
  });

  await prisma.orm.public.OfferExtensionRequest.upsert({
    create: {
      applicationId: applicationData("scenario-application-juan-logistics").id,
      createdAt: timestamp("2026-12-28T02:00:00.000Z"),
      offerId: juanOffer.id,
      reason:
        "I am waiting for the release of my scholarship clearance and would like to confirm my schedule with my adviser before accepting.",
      requestedById: student2.id,
      requestedUntil: timestamp("2027-01-12T09:00:00.000Z"),
      slug: "scenario-offer-extension-juan",
      status: "pending",
    },
    update: {
      requestedUntil: timestamp("2027-01-12T09:00:00.000Z"),
      reason:
        "I am waiting for the release of my scholarship clearance and would like to confirm my schedule with my adviser before accepting.",
      status: "pending",
    },
    conflictOn: ["slug"],
  });

  const offerFileBeatrice = await upsertFile({
    filename: "Bulacan-Medical-Offer-Beatrice-Lim.pdf",
    slug: "scenario-offer-pdf-beatrice",
    uploadedById: employer3.id,
  });

  await prisma.orm.public.Offer.upsert({
    create: {
      applicationId: applicationData("scenario-application-beatrice-health").id,
      companyPdfFileId: offerFileBeatrice.id,
      createdAt: timestamp("2026-10-13T02:00:00.000Z"),
      expiresAt: timestamp("2026-10-20T09:00:00.000Z"),
      offeredById: employer3.id,
      respondedAt: timestamp("2026-10-18T02:00:00.000Z"),
      senderNote:
        "We are pleased to offer you the Health Information Systems Intern position in our Medical Records office. Please confirm your acceptance so we can arrange your records orientation.",
      slug: "scenario-offer-beatrice",
      status: "accepted",
      updatedAt: timestamp("2026-10-18T02:00:00.000Z"),
      versionNo: 1,
    },
    update: {
      applicationId: applicationData("scenario-application-beatrice-health").id,
      companyPdfFileId: offerFileBeatrice.id,
      expiresAt: timestamp("2026-10-20T09:00:00.000Z"),
      offeredById: employer3.id,
      respondedAt: timestamp("2026-10-18T02:00:00.000Z"),
      senderNote:
        "We are pleased to offer you the Health Information Systems Intern position in our Medical Records office. Please confirm your acceptance so we can arrange your records orientation.",
      status: "accepted",
    },
    conflictOn: ["slug"],
  });

  const offerFileCarlos = await upsertFile({
    filename: "Northstar-Offer-Carlos-Ramos.pdf",
    slug: "scenario-offer-pdf-carlos",
    uploadedById: employer2.id,
  });

  await prisma.orm.public.Offer.upsert({
    create: {
      applicationId: applicationData("scenario-application-carlos-logistics")
        .id,
      companyPdfFileId: offerFileCarlos.id,
      createdAt: timestamp("2026-05-18T02:00:00.000Z"),
      expiresAt: timestamp("2026-05-25T09:00:00.000Z"),
      offeredById: employer2.id,
      respondedAt: timestamp("2026-05-22T02:00:00.000Z"),
      senderNote:
        "We are pleased to offer you the Logistics Operations Intern position. Please report to the Marilao dispatch office on your confirmed start date.",
      slug: "scenario-offer-carlos",
      status: "accepted",
      updatedAt: timestamp("2026-05-22T02:00:00.000Z"),
      versionNo: 1,
    },
    update: {
      applicationId: applicationData("scenario-application-carlos-logistics")
        .id,
      companyPdfFileId: offerFileCarlos.id,
      expiresAt: timestamp("2026-05-25T09:00:00.000Z"),
      offeredById: employer2.id,
      respondedAt: timestamp("2026-05-22T02:00:00.000Z"),
      senderNote:
        "We are pleased to offer you the Logistics Operations Intern position. Please report to the Marilao dispatch office on your confirmed start date.",
      status: "accepted",
    },
    conflictOn: ["slug"],
  });

  const juanInterview = await prisma.orm.public.InterviewRound.upsert({
    create: {
      applicationId: applicationData("scenario-application-juan-data").id,
      createdById: employer1.id,
      durationMinutes: 45,
      instructions:
        "Bring a printed copy of your resume and your latest report card. Enter through the 2nd floor reception and look for Ms. Morales.",
      location:
        "2F St. Martin Building, 118 MacArthur Highway, Bocaue, Bulacan",
      mode: "onsite",
      originalDurationMinutes: 45,
      originalStartsAt: timestamp("2027-01-06T01:00:00.000Z"),
      roundNumber: 1,
      rsvpAt: timestamp("2026-12-28T03:00:00.000Z"),
      scheduleVersion: 1,
      slug: "scenario-interview-juan-data",
      startsAt: timestamp("2027-01-06T01:00:00.000Z"),
      title: "Data Operations Panel Interview",
    },
    update: {
      applicationId: applicationData("scenario-application-juan-data").id,
      createdById: employer1.id,
      durationMinutes: 45,
      instructions:
        "Bring a printed copy of your resume and your latest report card. Enter through the 2nd floor reception and look for Ms. Morales.",
      location:
        "2F St. Martin Building, 118 MacArthur Highway, Bocaue, Bulacan",
      mode: "onsite",
      originalDurationMinutes: 45,
      originalStartsAt: timestamp("2027-01-06T01:00:00.000Z"),
      rsvpAt: timestamp("2026-12-28T03:00:00.000Z"),
      startsAt: timestamp("2027-01-06T01:00:00.000Z"),
      title: "Data Operations Panel Interview",
    },
    conflictOn: ["slug"],
  });

  await prisma.orm.public.InterviewRescheduleRequest.upsert({
    create: {
      applicationId: applicationData("scenario-application-juan-data").id,
      interviewId: juanInterview.id,
      proposedDurationMinutes: 45,
      proposedStartsAt: timestamp("2027-01-08T01:00:00.000Z"),
      reason:
        "I have a capstone project defense on January 6 and would like to request a move to January 8 at the same time.",
      requestedById: student2.id,
      requestedByRole: "student",
      slug: "scenario-reschedule-juan",
      status: "pending",
    },
    update: {
      proposedDurationMinutes: 45,
      proposedStartsAt: timestamp("2027-01-08T01:00:00.000Z"),
      reason:
        "I have a capstone project defense on January 6 and would like to request a move to January 8 at the same time.",
      status: "pending",
    },
    conflictOn: ["slug"],
  });

  await prisma.orm.public.InterviewRound.upsert({
    create: {
      applicationId: applicationData("scenario-application-student6-qa").id,
      createdById: employer1.id,
      durationMinutes: 30,
      instructions:
        "You will receive a video call link from the product lead 10 minutes before the interview.",
      mode: "video",
      originalDurationMinutes: 30,
      originalStartsAt: timestamp("2027-01-07T06:00:00.000Z"),
      roundNumber: 1,
      scheduleVersion: 1,
      slug: "scenario-interview-student6-qa",
      startsAt: timestamp("2027-01-07T06:00:00.000Z"),
      title: "QA Assistant Video Interview",
      videoLink: "https://meet.example.invalid/qa-intern-2027",
    },
    update: {
      startsAt: timestamp("2027-01-07T06:00:00.000Z"),
    },
    conflictOn: ["slug"],
  });

  const externalProof = await upsertFile({
    filename: "Northstar-Acceptance-Letter-Ana-Patricia-Cruz.pdf",
    slug: "scenario-external-proof-student5",
    uploadedById: student5.id,
  });

  await prisma.orm.public.ExternalPlacementRequest.upsert({
    create: {
      companyId: companyData("northstar-logistics").id,
      companyReviewStatus: "pending",
      enrollmentId: enrollmentOf(student5.id).id,
      expectedEndDate: day("2027-04-16"),
      expectedStartDate: day("2027-01-18"),
      positionTitle: "Supply Chain Assistant (External)",
      proofOfAcceptanceFileId: externalProof.id,
      responsibilities:
        "Assist the dispatch supervisor with delivery scheduling, supplier follow-up, and receiving documentation at the Marilao warehouse.",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      slug: "scenario-external-student5",
      status: "submitted",
      studentId: student5.id,
      studentNotes:
        "The company provided an acceptance letter after my interview with the operations supervisor. I am requesting approval for this external placement.",
      submittedAt: timestamp("2026-12-22T03:00:00.000Z"),
      supervisorContact: "+63 917 555 0122",
      supervisorName: "Engr. Ramon Aquino Cruz",
      workArrangement: "onsite",
      workLocation: "Km. 34 MacArthur Highway, Marilao, Bulacan",
    },
    update: {
      companyId: companyData("northstar-logistics").id,
      companyReviewStatus: "pending",
      enrollmentId: enrollmentOf(student5.id).id,
      expectedEndDate: day("2027-04-16"),
      expectedStartDate: day("2027-01-18"),
      positionTitle: "Supply Chain Assistant (External)",
      proofOfAcceptanceFileId: externalProof.id,
      responsibilities:
        "Assist the dispatch supervisor with delivery scheduling, supplier follow-up, and receiving documentation at the Marilao warehouse.",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      status: "submitted",
      studentId: student5.id,
      studentNotes:
        "The company provided an acceptance letter after my interview with the operations supervisor. I am requesting approval for this external placement.",
      supervisorContact: "+63 917 555 0122",
      supervisorName: "Engr. Ramon Aquino Cruz",
      workArrangement: "onsite",
      workLocation: "Km. 34 MacArthur Highway, Marilao, Bulacan",
    },
    conflictOn: ["slug"],
  });

  const placementSeeds = [
    {
      slug: "scenario-placement-maria",
      student: student1,
      applicationSlug: "scenario-application-maria-data",
      postingSlug: "scenario-posting",
      companySlug: "scenario-company",
      positionTitle: "Junior Data Analyst Intern",
      workLocation:
        "2F St. Martin Building, 118 MacArthur Highway, Bocaue, Bulacan",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      supervisorName: "Marco Antonio Reyes",
      supervisorContact: "+63 917 555 0111",
      status: "active" as const,
      confirmedAt: timestamp("2026-10-07T03:30:00.000Z"),
      officialStartDate: day("2026-11-03"),
      officialCompletionDate: day("2027-02-12"),
      deployedAt: timestamp("2026-11-03T00:30:00.000Z"),
      createdAt: timestamp("2026-10-07T03:30:00.000Z"),
      pefUnlockedAt: null,
      creditTargetReachedAt: null,
      ledgerApprovedAt: null,
    },
    {
      slug: "scenario-placement-beatrice",
      student: student3,
      applicationSlug: "scenario-application-beatrice-health",
      postingSlug: "scenario-posting-health-info",
      companySlug: "bulacan-medical-center",
      positionTitle: "Health Information Systems Intern",
      workLocation: "45 Rizal Street, Barangay Poblacion, Bocaue, Bulacan",
      schedule: "Monday to Friday, 7:30 AM to 4:30 PM",
      supervisorName: "Dr. Ramon Salazar",
      supervisorContact: "+63 917 555 0121",
      status: "active" as const,
      confirmedAt: timestamp("2026-10-18T02:30:00.000Z"),
      officialStartDate: day("2026-11-10"),
      officialCompletionDate: day("2027-02-19"),
      deployedAt: timestamp("2026-11-10T00:30:00.000Z"),
      createdAt: timestamp("2026-10-18T02:30:00.000Z"),
      pefUnlockedAt: null,
      creditTargetReachedAt: null,
      ledgerApprovedAt: null,
    },
    {
      slug: "scenario-placement-carlos",
      student: student4,
      applicationSlug: "scenario-application-carlos-logistics",
      postingSlug: "scenario-posting-logistics",
      companySlug: "northstar-logistics",
      positionTitle: "Logistics Operations Intern",
      workLocation: "Km. 34 MacArthur Highway, Marilao, Bulacan",
      schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
      supervisorName: "Engr. Ramon Aquino Cruz",
      supervisorContact: "+63 917 555 0112",
      status: "pending_completion_review" as const,
      confirmedAt: timestamp("2026-05-22T02:30:00.000Z"),
      officialStartDate: day("2026-06-01"),
      officialCompletionDate: day("2026-09-15"),
      deployedAt: timestamp("2026-06-01T00:30:00.000Z"),
      createdAt: timestamp("2026-05-22T02:30:00.000Z"),
      pefUnlockedAt: timestamp("2026-07-13T02:00:00.000Z"),
      creditTargetReachedAt: timestamp("2026-07-23T02:00:00.000Z"),
      ledgerApprovedAt: timestamp("2026-08-04T02:00:00.000Z"),
    },
  ];

  log("Scenario: applications seeded. Seeding placements.");

  const placements = new Map<
    string,
    Awaited<ReturnType<typeof prisma.orm.public.Placement.upsert>>
  >();

  await Promise.all(
    placementSeeds.map(async (seed) => {
      const enrollment = enrollmentOf(seed.student.id);
      const posting = postingData(seed.postingSlug);

      const placement = await prisma.orm.public.Placement.upsert({
        create: {
          adviserId: adviser.id,
          applicationId: applicationData(seed.applicationSlug).id,
          branchId: null,
          carryOverMinutes: 0,
          companyId: companyData(seed.companySlug).id,
          confirmedAt: seed.confirmedAt,
          createdAt: seed.createdAt,
          creditCeilingHoursSnapshot: 360,
          creditTargetReachedAt: seed.creditTargetReachedAt,
          dailyLimitMinutesSnapshot: 480,
          deployedAt: seed.deployedAt,
          enrollmentId: enrollment.id,
          ledgerApprovedAt: seed.ledgerApprovedAt,
          officialCompletionDate: seed.officialCompletionDate,
          officialStartDate: seed.officialStartDate,
          pefThresholdHoursSnapshot: 240,
          pefUnlockedAt: seed.pefUnlockedAt,
          positionTitle: seed.positionTitle,
          postingId: posting.id,
          programId: bsis.id,
          requiredHoursSnapshot: 300,
          schedule: seed.schedule,
          sectionId: section.id,
          slug: seed.slug,
          source: "internal",
          status: seed.status,
          studentId: seed.student.id,
          supervisorContact: seed.supervisorContact,
          supervisorName: seed.supervisorName,
          updatedAt: seed.createdAt,
          workArrangement: "onsite",
          workLocation: seed.workLocation,
        },
        update: {
          adviserId: adviser.id,
          applicationId: applicationData(seed.applicationSlug).id,
          companyId: companyData(seed.companySlug).id,
          confirmedAt: seed.confirmedAt,
          creditCeilingHoursSnapshot: 360,
          creditTargetReachedAt: seed.creditTargetReachedAt,
          dailyLimitMinutesSnapshot: 480,
          deployedAt: seed.deployedAt,
          enrollmentId: enrollment.id,
          ledgerApprovedAt: seed.ledgerApprovedAt,
          officialCompletionDate: seed.officialCompletionDate,
          officialStartDate: seed.officialStartDate,
          pefThresholdHoursSnapshot: 240,
          pefUnlockedAt: seed.pefUnlockedAt,
          positionTitle: seed.positionTitle,
          postingId: posting.id,
          programId: bsis.id,
          requiredHoursSnapshot: 300,
          schedule: seed.schedule,
          sectionId: section.id,
          status: seed.status,
          studentId: seed.student.id,
          supervisorContact: seed.supervisorContact,
          supervisorName: seed.supervisorName,
          workArrangement: "onsite",
          workLocation: seed.workLocation,
        },
        conflictOn: ["slug"],
      });

      placements.set(seed.slug, placement);
    })
  );

  const placementData = (slug: string) => {
    const placement = placements.get(slug);

    if (placement === undefined) {
      throw new Error(`Scenario placement missing: ${slug}`);
    }

    return placement;
  };

  const agreementSeeds = [
    {
      slug: "scenario-moa-shared-primera",
      companySlug: "scenario-company",
      ref: "MOA-LCC-PDSI-2026-2027-001",
      file: moaFile,
    },
    {
      slug: "scenario-moa-shared-northstar",
      companySlug: "northstar-logistics",
      ref: "MOA-LCC-NLFC-2026-2027-004",
      file: null,
    },
    {
      slug: "scenario-moa-shared-medical",
      companySlug: "bulacan-medical-center",
      ref: "MOA-LCC-BCMC-2026-2027-002",
      file: null,
    },
  ];

  const agreements = new Map<
    string,
    Awaited<ReturnType<typeof prisma.orm.public.MoaSharedAgreement.upsert>>
  >();

  await Promise.all(
    agreementSeeds.map(async (seed) => {
      const company = companyData(seed.companySlug);

      const agreement = await prisma.orm.public.MoaSharedAgreement.upsert({
        create: {
          agreementReference: seed.ref,
          companyId: company.id,
          coveredFrom: day("2026-06-01"),
          coveredProgramId: bsis.id,
          coveredUntil: day("2027-05-31"),
          documentId: seed.file?.id ?? null,
          isActive: true,
          notarized: true,
          notes:
            "Notarized institutional MOA covering BSIS internship deployments for academic year 2026-2027.",
          slug: seed.slug,
        },
        update: {
          agreementReference: seed.ref,
          companyId: company.id,
          coveredFrom: day("2026-06-01"),
          coveredProgramId: bsis.id,
          coveredUntil: day("2027-05-31"),
          documentId: seed.file?.id ?? null,
          isActive: true,
          notarized: true,
          notes:
            "Notarized institutional MOA covering BSIS internship deployments for academic year 2026-2027.",
        },
        conflictOn: ["slug"],
      });

      agreements.set(seed.slug, agreement);
    })
  );

  const coverageSeeds = [
    {
      slug: "scenario-moa-coverage-maria",
      placementSlug: "scenario-placement-maria",
      agreementSlug: "scenario-moa-shared-primera",
      from: day("2026-11-03"),
      until: day("2027-02-12"),
      ref: "MOA-LCC-PDSI-2026-2027-001",
    },
    {
      slug: "scenario-moa-coverage-beatrice",
      placementSlug: "scenario-placement-beatrice",
      agreementSlug: "scenario-moa-shared-medical",
      from: day("2026-11-10"),
      until: day("2027-02-19"),
      ref: "MOA-LCC-BCMC-2026-2027-002",
    },
    {
      slug: "scenario-moa-coverage-carlos",
      placementSlug: "scenario-placement-carlos",
      agreementSlug: "scenario-moa-shared-northstar",
      from: day("2026-06-01"),
      until: day("2026-09-15"),
      ref: "MOA-LCC-NLFC-2026-2027-004",
    },
  ];

  await Promise.all(
    coverageSeeds.map(async (seed) => {
      const placement = placementData(seed.placementSlug);
      const agreement = agreements.get(seed.agreementSlug);

      if (agreement === undefined) {
        throw new Error(`Scenario agreement missing: ${seed.agreementSlug}`);
      }

      await prisma.orm.public.PlacementMoaCoverage.upsert({
        create: {
          agreementReference: seed.ref,
          companyId: placement.companyId,
          coveredFrom: seed.from,
          coveredProgramId: bsis.id,
          coveredUntil: seed.until,
          coveredWorkplace: placement.workLocation,
          documentId: null,
          isActive: true,
          notarized: true,
          notes: "Coverage confirmed for the student's BSIS deployment.",
          placementId: placement.id,
          sharedAgreementId: agreement.id,
          slug: seed.slug,
          verifiedAt: timestamp("2026-10-30T02:00:00.000Z"),
          verifiedById: adviser.id,
        },
        update: {
          agreementReference: seed.ref,
          companyId: placement.companyId,
          coveredFrom: seed.from,
          coveredProgramId: bsis.id,
          coveredUntil: seed.until,
          coveredWorkplace: placement.workLocation,
          isActive: true,
          notarized: true,
          notes: "Coverage confirmed for the student's BSIS deployment.",
          placementId: placement.id,
          sharedAgreementId: agreement.id,
          verifiedAt: timestamp("2026-10-30T02:00:00.000Z"),
          verifiedById: adviser.id,
        },
        conflictOn: ["slug"],
      });
    })
  );

  const upsertSubmission = async (input: {
    slug: string;
    placementSlug: string;
    requirementSlug: string;
    status:
      | "pending_submission"
      | "submitted"
      | "under_review"
      | "needs_revision"
      | "approved"
      | "rejected"
      | "superseded"
      | "waived";
    fileSlug?: string;
    filename?: string;
    uploadedById: bigint;
    versionNo?: number;
    submissionNotes?: string;
    reviewedById?: bigint;
    reviewFeedback?: string;
    submittedAt?: Date;
    reviewedAt?: Date;
    dueDate?: string;
  }) => {
    const placement = placementData(input.placementSlug);
    const requirement = requirementBySlug.get(input.requirementSlug);

    if (requirement === undefined) {
      throw new Error(
        `Submission requirement missing: ${input.requirementSlug}`
      );
    }

    let fileId: bigint | null = null;

    if (input.fileSlug !== undefined && input.filename !== undefined) {
      const file = await upsertFile({
        filename: input.filename,
        slug: input.fileSlug,
        uploadedById: input.uploadedById,
      });

      fileId = file.id;
    }

    const versionNo = input.versionNo ?? 1;

    const submission = await prisma.orm.public.DocumentSubmission.upsert({
      create: {
        dueDate: input.dueDate ?? null,
        placementId: placement.id,
        requirementId: requirement.id,
        reviewFeedback: input.reviewFeedback ?? null,
        reviewedAt: input.reviewedAt ?? null,
        reviewedById: input.reviewedById ?? null,
        status: input.status,
        studentId: placement.studentId,
        slug: input.slug,
        submittedAt: input.submittedAt ?? null,
      },
      update: {
        dueDate: input.dueDate ?? null,
        requirementId: requirement.id,
        reviewFeedback: input.reviewFeedback ?? null,
        reviewedAt: input.reviewedAt ?? null,
        reviewedById: input.reviewedById ?? null,
        status: input.status,
        submittedAt: input.submittedAt ?? null,
      },
      conflictOn: ["slug"],
    });

    if (fileId === null) {
      await prisma.orm.public.DocumentSubmission.where({
        id: submission.id,
      }).updateFirst({
        approvedVersionId: null,
      });

      return submission;
    }

    const version = await prisma.orm.public.DocumentSubmissionVersion.upsert({
      create: {
        createdAt: input.submittedAt ?? timestamp("2026-10-20T02:00:00.000Z"),
        fileId,
        isCurrent: true,
        slug: `${input.slug}-v${versionNo}`,
        submissionId: submission.id,
        submissionNotes:
          input.submissionNotes ?? "Submitted for adviser review.",
        uploadedById: input.uploadedById,
        versionNo,
      },
      update: {
        fileId,
        isCurrent: true,
        submissionNotes:
          input.submissionNotes ?? "Submitted for adviser review.",
        uploadedById: input.uploadedById,
        versionNo,
      },
      conflictOn: ["slug"],
    });

    const approvedVersionId = input.status === "approved" ? version.id : null;

    return await prisma.orm.public.DocumentSubmission.where({
      id: submission.id,
    }).updateFirst({
      approvedVersionId,
    });
  };

  const preDeploymentRequirements = [
    { slug: "resume", filename: "Resume.pdf" },
    { slug: "moa", filename: "Memorandum-of-Agreement-signed.pdf" },
    { slug: "scr", filename: "Statement-of-Co-Responsibility-signed.pdf" },
    { slug: "endorsement-letter", filename: "Endorsement-Letter-signed.pdf" },
    {
      slug: "company-acceptance-form",
      filename: "Company-Acceptance-Form-signed.pdf",
    },
    { slug: "valid-ids", filename: "Student-and-Guardian-Valid-IDs.pdf" },
    { slug: "com", filename: "Certificate-of-Matriculation.pdf" },
  ];

  const preDeploymentPlan = [
    {
      placementSlug: "scenario-placement-maria",
      student: student1,
      submittedAt: timestamp("2026-10-20T02:00:00.000Z"),
      reviewedAt: timestamp("2026-10-23T02:00:00.000Z"),
      dueDate: day("2026-10-30"),
    },
    {
      placementSlug: "scenario-placement-beatrice",
      student: student3,
      submittedAt: timestamp("2026-10-30T02:00:00.000Z"),
      reviewedAt: timestamp("2026-11-03T02:00:00.000Z"),
      dueDate: day("2026-11-06"),
    },
    {
      placementSlug: "scenario-placement-carlos",
      student: student4,
      submittedAt: timestamp("2026-05-25T02:00:00.000Z"),
      reviewedAt: timestamp("2026-05-28T02:00:00.000Z"),
      dueDate: day("2026-05-29"),
    },
  ];

  await Promise.all(
    preDeploymentPlan.map(async (plan) => {
      await Promise.all(
        preDeploymentRequirements.map(async (requirement) => {
          const fileSlug = `scenario-doc-${plan.placementSlug}-${requirement.slug}`;
          const filename = `${requirement.filename.replace(/\.pdf$/u, "")}-${plan.student.surname}.pdf`;

          await upsertSubmission({
            dueDate: plan.dueDate,
            fileSlug,
            filename,
            placementSlug: plan.placementSlug,
            requirementSlug: requirement.slug,
            reviewFeedback:
              "Reviewed and approved. Keep a copy with your deployment records.",
            reviewedAt: plan.reviewedAt,
            reviewedById: adviser.id,
            status: "approved",
            submissionNotes:
              "Signed copy uploaded for pre-deployment clearance.",
            submittedAt: plan.submittedAt,
            slug: `scenario-submission-${plan.placementSlug}-${requirement.slug}`,
            uploadedById: plan.student.id,
          });
        })
      );
    })
  );

  await upsertSubmission({
    dueDate: day("2026-12-05"),
    fileSlug: "scenario-doc-maria-ledger-week4",
    filename: "Daily-Activity-Ledger-Week4-Santos.pdf",
    placementSlug: "scenario-placement-maria",
    requirementSlug: "ledger",
    status: "submitted",
    submissionNotes:
      "Submitted the signed ledger covering November 23 to November 27.",
    submittedAt: timestamp("2026-11-30T02:30:00.000Z"),
    slug: "scenario-submission-maria-ledger",
    uploadedById: student1.id,
  });

  await upsertSubmission({
    dueDate: day("2026-12-02"),
    fileSlug: "scenario-doc-maria-war-week4",
    filename: "Weekly-Accomplishment-Report-Week4-Santos.pdf",
    placementSlug: "scenario-placement-maria",
    requirementSlug: "weekly-accomplishment-report",
    status: "submitted",
    submissionNotes:
      "Submitted the signed weekly accomplishment report for adviser review.",
    submittedAt: timestamp("2026-11-30T03:00:00.000Z"),
    slug: "scenario-submission-maria-war",
    uploadedById: student1.id,
  });

  await upsertSubmission({
    dueDate: day("2026-12-15"),
    fileSlug: "scenario-doc-carlos-narrative-v1",
    filename: "Narrative-Report-Carlos-Ramos-v1.pdf",
    placementSlug: "scenario-placement-carlos",
    requirementSlug: "narrative-report",
    reviewFeedback:
      "Please add a summary of your dispatch documentation tasks and attach the supervisor sign-off.",
    reviewedAt: timestamp("2026-12-10T02:00:00.000Z"),
    reviewedById: adviser.id,
    status: "submitted",
    submissionNotes:
      "Revised narrative report with supervisor sign-off and dispatch examples.",
    submittedAt: timestamp("2026-12-18T02:00:00.000Z"),
    slug: "scenario-submission-carlos-narrative",
    uploadedById: student4.id,
    versionNo: 2,
  });

  const narrativeFile = await upsertFile({
    filename: "Narrative-Report-Carlos-Ramos-v1.pdf",
    slug: "scenario-doc-carlos-narrative-v1-old",
    uploadedById: student4.id,
  });

  const narrativeSubmissionRecord =
    await prisma.orm.public.DocumentSubmission.where({
      slug: "scenario-submission-carlos-narrative",
    }).firstOrThrow();

  await prisma.orm.public.DocumentSubmissionVersion.upsert({
    create: {
      createdAt: timestamp("2026-12-02T02:00:00.000Z"),
      fileId: narrativeFile.id,
      isCurrent: false,
      slug: "scenario-submission-carlos-narrative-v1",
      submissionId: narrativeSubmissionRecord.id,
      submissionNotes: "Initial narrative report submitted for review.",
      uploadedById: student4.id,
      versionNo: 1,
    },
    update: { isCurrent: false },
    conflictOn: ["slug"],
  });

  const narrativeSubmission = await prisma.orm.public.DocumentSubmission.where({
    slug: "scenario-submission-carlos-narrative",
  }).firstOrThrow();

  const existingNarrativeReview = await prisma.orm.public.NarrativeReview.where(
    {
      placementId: narrativeSubmission.placementId,
      action: "return",
      revision: 1,
    }
  ).first();

  if (existingNarrativeReview === null) {
    await prisma.orm.public.NarrativeReview.create({
      action: "return",
      adviserId: adviser.id,
      feedback:
        "Please add a summary of your dispatch documentation tasks and attach the supervisor sign-off.",
      placementId: narrativeSubmission.placementId,
      reviewedAt: timestamp("2026-12-10T02:00:00.000Z"),
      revision: 1,
    });
  }

  await prisma.orm.public.PlacementLedger.upsert({
    create: {
      departmentPeriods: json([
        {
          department: "Data Operations and Reporting",
          endedOn: "2026-12-11",
          notes: "Sales reporting and data quality checks.",
          startedOn: "2026-11-03",
        },
        {
          department: "Information Technology Support",
          endedOn: null,
          notes: "Service desk rotation and hardware inventory.",
          startedOn: "2026-12-14",
        },
      ]),
      placementId: placementData("scenario-placement-maria").id,
      privateDetails:
        "Supervisor: Marco Antonio Reyes. Intern pass: PDSI-INT-2026-014. Workstation: Data Lab 3F.",
      slug: "scenario-ledger-maria",
      updatedById: adviser.id,
    },
    update: {
      departmentPeriods: json([
        {
          department: "Data Operations and Reporting",
          endedOn: "2026-12-11",
          notes: "Sales reporting and data quality checks.",
          startedOn: "2026-11-03",
        },
        {
          department: "Information Technology Support",
          endedOn: null,
          notes: "Service desk rotation and hardware inventory.",
          startedOn: "2026-12-14",
        },
      ]),
      privateDetails:
        "Supervisor: Marco Antonio Reyes. Intern pass: PDSI-INT-2026-014. Workstation: Data Lab 3F.",
      updatedById: adviser.id,
    },
    conflictOn: ["slug"],
  });

  await prisma.orm.public.PlacementLedger.upsert({
    create: {
      departmentPeriods: json([
        {
          department: "Medical Records and Health Information",
          endedOn: "2026-12-04",
          notes: "Outpatient records encoding and filing.",
          startedOn: "2026-11-10",
        },
        {
          department: "Admitting and Census Office",
          endedOn: null,
          notes: "Daily census summaries and discharge clearances.",
          startedOn: "2026-12-07",
        },
      ]),
      placementId: placementData("scenario-placement-beatrice").id,
      privateDetails:
        "Supervisor: Dr. Ramon Salazar. Intern badge: BCMC-2026-042.",
      slug: "scenario-ledger-beatrice",
      updatedById: adviser.id,
    },
    update: {
      departmentPeriods: json([
        {
          department: "Medical Records and Health Information",
          endedOn: "2026-12-04",
          notes: "Outpatient records encoding and filing.",
          startedOn: "2026-11-10",
        },
        {
          department: "Admitting and Census Office",
          endedOn: null,
          notes: "Daily census summaries and discharge clearances.",
          startedOn: "2026-12-07",
        },
      ]),
      privateDetails:
        "Supervisor: Dr. Ramon Salazar. Intern badge: BCMC-2026-042.",
      updatedById: adviser.id,
    },
    conflictOn: ["slug"],
  });

  await prisma.orm.public.PlacementLedger.upsert({
    create: {
      departmentPeriods: json([
        {
          department: "Dispatch and Route Coordination",
          endedOn: "2026-06-30",
          notes: "Manifest checking and route board updates.",
          startedOn: "2026-06-01",
        },
        {
          department: "Warehouse Receiving and Inventory",
          endedOn: "2026-07-31",
          notes: "Stock counts and receiving documentation.",
          startedOn: "2026-07-01",
        },
        {
          department: "Operations Reporting",
          endedOn: "2026-08-21",
          notes: "Weekly delivery reports and trip billing verification.",
          startedOn: "2026-08-03",
        },
      ]),
      placementId: placementData("scenario-placement-carlos").id,
      privateDetails:
        "Supervisor: Engr. Ramon Aquino Cruz. Intern ID: NLFC-INT-2026-007.",
      slug: "scenario-ledger-carlos",
      updatedById: adviser.id,
    },
    update: {
      departmentPeriods: json([
        {
          department: "Dispatch and Route Coordination",
          endedOn: "2026-06-30",
          notes: "Manifest checking and route board updates.",
          startedOn: "2026-06-01",
        },
        {
          department: "Warehouse Receiving and Inventory",
          endedOn: "2026-07-31",
          notes: "Stock counts and receiving documentation.",
          startedOn: "2026-07-01",
        },
        {
          department: "Operations Reporting",
          endedOn: "2026-08-21",
          notes: "Weekly delivery reports and trip billing verification.",
          startedOn: "2026-08-03",
        },
      ]),
      placementId: placementData("scenario-placement-carlos").id,
      privateDetails:
        "Supervisor: Engr. Ramon Aquino Cruz. Intern ID: NLFC-INT-2026-007.",
      slug: "scenario-ledger-carlos",
      updatedById: adviser.id,
    },
    conflictOn: ["slug"],
  });

  const mariaPlacement = placementData("scenario-placement-maria");
  const beatricePlacement = placementData("scenario-placement-beatrice");
  const carlosPlacement = placementData("scenario-placement-carlos");

  await prisma.orm.public.PlacementHold.upsert({
    create: {
      createdById: adviser.id,
      endsOn: day("2026-11-16"),
      reason: "Typhoon signal number 2 suspension ordered by the school.",
      releasedAt: timestamp("2026-11-17T00:30:00.000Z"),
      releasedById: adviser.id,
      releaseReason: "Classes and office work resumed.",
      slug: "scenario-hold-maria-typhoon",
      source: "school",
      startsOn: day("2026-11-16"),
      status: "released",
      placementId: mariaPlacement.id,
    },
    update: {
      releaseReason: "Classes and office work resumed.",
      status: "released",
    },
    conflictOn: ["slug"],
  });

  await prisma.orm.public.PlacementHold.upsert({
    create: {
      createdById: employer1.id,
      endsOn: day("2027-01-01"),
      reason:
        "New Year company shutdown. No interns are required to report on these dates.",
      slug: "scenario-hold-maria-newyear",
      source: "company",
      startsOn: day("2026-12-31"),
      status: "active",
      placementId: mariaPlacement.id,
    },
    update: {
      reason:
        "New Year company shutdown. No interns are required to report on these dates.",
      status: "active",
    },
    conflictOn: ["slug"],
  });

  const overtimeFile = await upsertFile({
    filename: "Overtime-Authorization-December-5-Santos.pdf",
    slug: "scenario-overtime-maria-doc",
    uploadedById: student1.id,
  });

  await prisma.orm.public.OvertimeAuthorization.upsert({
    create: {
      conditions:
        "Required for the December 5 inventory reconciliation with the accounting team. Maximum of four hours.",
      coveredFrom: day("2026-12-05"),
      coveredUntil: day("2026-12-05"),
      decidedAt: null,
      decidedById: null,
      decisionReason: null,
      documentId: overtimeFile.id,
      maxMinutes: 240,
      placementId: mariaPlacement.id,
      slug: "scenario-overtime-maria-december",
      status: "pending",
      studentId: student1.id,
      submittedAt: timestamp("2026-12-01T02:00:00.000Z"),
    },
    update: {
      conditions:
        "Required for the December 5 inventory reconciliation with the accounting team. Maximum of four hours.",
      coveredFrom: day("2026-12-05"),
      coveredUntil: day("2026-12-05"),
      documentId: overtimeFile.id,
      maxMinutes: 240,
      placementId: mariaPlacement.id,
      status: "pending",
      studentId: student1.id,
    },
    conflictOn: ["slug"],
  });

  const upsertWorkDay = async (input: {
    placementId: bigint;
    studentId: bigint;
    adviserId: bigint;
    workDate: string;
    status: "approved" | "submitted" | "needs_revision";
    tasks: readonly (readonly [string, string, string | null])[];
    taskIndex: number;
    reviewReason?: string;
    fileId?: bigint;
  }) => {
    const task = input.tasks[input.taskIndex % input.tasks.length];

    if (task === undefined) {
      throw new Error("Scenario journal task missing.");
    }

    const journalSlug = `scenario-journal-${input.placementId}-${input.workDate}`;
    const timeSlug = `scenario-time-${input.placementId}-${input.workDate}`;
    const timeIn = timestamp(`${input.workDate}T00:00:00.000Z`);
    const timeOut = timestamp(`${input.workDate}T09:00:00.000Z`);
    const submittedAt = timestamp(`${input.workDate}T10:00:00.000Z`);
    const reviewedAt = timestamp(`${input.workDate}T23:30:00.000Z`);

    const journal = await prisma.orm.public.DailyJournal.upsert({
      create: {
        accomplishments: task[0],
        concerns: task[2],
        createdAt: timestamp(`${input.workDate}T09:30:00.000Z`),
        journalDate: day(input.workDate),
        placementId: input.placementId,
        skillsDeveloped: task[1],
        slug: journalSlug,
        status: "saved",
        studentId: input.studentId,
        updatedAt: timestamp(`${input.workDate}T09:30:00.000Z`),
      },
      update: {
        accomplishments: task[0],
        concerns: task[2],
        skillsDeveloped: task[1],
        status: "saved",
      },
      conflictOn: ["slug"],
    });

    const timeRecord = await prisma.orm.public.TimeRecord.upsert({
      create: {
        breakMinutes: 60,
        createdAt: submittedAt,
        journalId: journal.id,
        placementId: input.placementId,
        renderedMinutes: 480,
        reviewReason: input.reviewReason ?? null,
        reviewedAt: input.status === "submitted" ? null : reviewedAt,
        reviewedById: input.status === "submitted" ? null : input.adviserId,
        slug: timeSlug,
        status: input.status,
        studentId: input.studentId,
        submittedAt,
        supportingEvidenceFileId: input.fileId ?? null,
        timeIn,
        timeOut,
        updatedAt: reviewedAt,
        workDate: day(input.workDate),
      },
      update: {
        breakMinutes: 60,
        journalId: journal.id,
        renderedMinutes: 480,
        reviewReason: input.reviewReason ?? null,
        reviewedAt: input.status === "submitted" ? null : reviewedAt,
        reviewedById: input.status === "submitted" ? null : input.adviserId,
        status: input.status,
        submittedAt,
        supportingEvidenceFileId: input.fileId ?? null,
        timeIn,
        timeOut,
        workDate: day(input.workDate),
      },
      conflictOn: ["slug"],
    });

    return { journal, timeRecord };
  };

  await Promise.all(
    weekdayDates("2026-11-03", "2026-11-30")
      .entries()
      .map(async ([index, workDate]) => {
        await upsertWorkDay({
          adviserId: adviser.id,
          placementId: mariaPlacement.id,
          status: "approved",
          studentId: student1.id,
          taskIndex: index,
          tasks: DATA_JOURNAL_TASKS,
          workDate,
        });
      })
  );

  await Promise.all(
    weekdayDates("2026-12-01", "2026-12-04")
      .entries()
      .map(async ([index, workDate]) => {
        await upsertWorkDay({
          adviserId: adviser.id,
          placementId: mariaPlacement.id,
          status: "submitted",
          studentId: student1.id,
          taskIndex: 20 + index,
          tasks: DATA_JOURNAL_TASKS,
          workDate,
        });
      })
  );

  await upsertWorkDay({
    adviserId: adviser.id,
    placementId: mariaPlacement.id,
    reviewReason:
      "The time out should be 5:00 p.m. after the one-hour break. Please correct and resubmit.",
    status: "needs_revision",
    studentId: student1.id,
    taskIndex: 4,
    tasks: DATA_JOURNAL_TASKS,
    workDate: "2026-12-07",
  });

  await Promise.all(
    weekdayDates("2026-11-10", "2026-11-27")
      .entries()
      .map(async ([index, workDate]) => {
        await upsertWorkDay({
          adviserId: adviser.id,
          placementId: beatricePlacement.id,
          status: "approved",
          studentId: student3.id,
          taskIndex: index,
          tasks: HEALTH_JOURNAL_TASKS,
          workDate,
        });
      })
  );

  const carlosDates: string[] = [];
  {
    const cursor = date("2026-06-01");
    let remainingMinutes = 18_000;

    while (remainingMinutes > 0) {
      const weekday = cursor.getUTCDay();

      if (weekday !== 0 && weekday !== 6) {
        carlosDates.push(cursor.toISOString().slice(0, 10));
        remainingMinutes -= Math.min(480, remainingMinutes);
      }

      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  await Promise.all(
    carlosDates.entries().map(async ([index, workDate]) => {
      if (index < carlosDates.length - 1) {
        await upsertWorkDay({
          adviserId: adviser.id,
          placementId: carlosPlacement.id,
          status: "approved",
          studentId: student4.id,
          taskIndex: index,
          tasks: LOGISTICS_JOURNAL_TASKS,
          workDate,
        });
      } else {
        const journalSlug = `scenario-journal-${carlosPlacement.id}-${workDate}`;
        const timeSlug = `scenario-time-${carlosPlacement.id}-${workDate}`;

        const task =
          LOGISTICS_JOURNAL_TASKS[index % LOGISTICS_JOURNAL_TASKS.length];

        if (task === undefined) {
          throw new Error("Scenario logistics task missing.");
        }

        const journal = await prisma.orm.public.DailyJournal.upsert({
          create: {
            accomplishments: task[0],
            concerns: task[2],
            journalDate: day(workDate),
            placementId: carlosPlacement.id,
            skillsDeveloped: task[1],
            slug: journalSlug,
            status: "saved",
            studentId: student4.id,
          },
          update: { accomplishments: task[0], skillsDeveloped: task[1] },
          conflictOn: ["slug"],
        });

        await prisma.orm.public.TimeRecord.upsert({
          create: {
            breakMinutes: 0,
            journalId: journal.id,
            placementId: carlosPlacement.id,
            renderedMinutes: 240,
            reviewedAt: timestamp(`${workDate}T23:30:00.000Z`),
            reviewedById: adviser.id,
            slug: timeSlug,
            status: "approved",
            studentId: student4.id,
            submittedAt: timestamp(`${workDate}T04:30:00.000Z`),
            timeIn: timestamp(`${workDate}T00:00:00.000Z`),
            timeOut: timestamp(`${workDate}T04:00:00.000Z`),
            workDate: day(workDate),
          },
          update: {
            renderedMinutes: 240,
            status: "approved",
            timeIn: timestamp(`${workDate}T00:00:00.000Z`),
            timeOut: timestamp(`${workDate}T04:00:00.000Z`),
            workDate: day(workDate),
          },
          conflictOn: ["slug"],
        });
      }
    })
  );

  const upsertWeeklyReport = async (input: {
    slug: string;
    placementSlug: string;
    studentId: bigint;
    weekStart: string;
    weekEnd: string;
    summary: string;
    skills: string;
    status: "draft" | "submitted" | "approved";
    fileSlug?: string | undefined;
    filename?: string | undefined;
    submittedAt?: Date | undefined;
    reviewedAt?: Date | undefined;
    reviewFeedback?: string | undefined;
    reviewerId?: bigint | undefined;
  }) => {
    const placement = placementData(input.placementSlug);

    const file =
      input.fileSlug !== undefined && input.filename !== undefined
        ? await upsertFile({
            filename: input.filename,
            slug: input.fileSlug,
            uploadedById: input.studentId,
          })
        : null;

    const report = await prisma.orm.public.WeeklyReport.upsert({
      create: {
        placementId: placement.id,
        reviewFeedback: input.reviewFeedback ?? null,
        reviewedAt: input.reviewedAt ?? null,
        reviewedById: input.reviewerId ?? null,
        skillsDeveloped: input.skills,
        slug: input.slug,
        status: input.status,
        studentId: input.studentId,
        submittedAt: input.submittedAt ?? null,
        supportingFileId: file?.id ?? null,
        summary: input.summary,
        weekEndDate: day(input.weekEnd),
        weekStartDate: day(input.weekStart),
      },
      update: {
        reviewFeedback: input.reviewFeedback ?? null,
        reviewedAt: input.reviewedAt ?? null,
        reviewedById: input.reviewerId ?? null,
        skillsDeveloped: input.skills,
        status: input.status,
        submittedAt: input.submittedAt ?? null,
        supportingFileId: file?.id ?? null,
        summary: input.summary,
        weekEndDate: day(input.weekEnd),
        weekStartDate: day(input.weekStart),
      },
      conflictOn: ["slug"],
    });

    if (
      file !== null &&
      input.submittedAt !== undefined &&
      input.status !== "draft"
    ) {
      await prisma.orm.public.WeeklyReportVersion.upsert({
        create: {
          contentSha256: createHash("sha256").update(input.slug).digest("hex"),
          dayStatuses: json([]),
          fileId: file.id,
          reportId: report.id,
          revision: 1,
          slug: `${input.slug}-v1`,
          structuredSnapshot: json({
            weekEnd: input.weekEnd,
            weekStart: input.weekStart,
          }),
          submittedAt: input.submittedAt,
          submittedById: input.studentId,
          summary: input.summary,
        },
        update: {
          contentSha256: createHash("sha256").update(input.slug).digest("hex"),
          fileId: file.id,
          summary: input.summary,
        },
        conflictOn: ["reportId", "revision"],
      });
    }

    return report;
  };

  const mariaReports = [
    {
      slug: "scenario-war-maria-week1",
      weekStart: "2026-11-02",
      weekEnd: "2026-11-08",
      status: "approved" as const,
      summary:
        "Orientation on branch reporting, learned the sales validation checklist, and completed daily data checks for the Bocaue and Marilao branches. Prepared the first draft of the weekly collections summary.",
      skills:
        "Spreadsheet validation, report checking, and branch coordination.",
      submittedAt: timestamp("2026-11-09T02:00:00.000Z"),
      reviewedAt: timestamp("2026-11-10T03:00:00.000Z"),
      reviewFeedback:
        "Well documented. Keep the supervisor initials on each daily entry.",
      fileSlug: "scenario-war-maria-week1",
      filename: "WAR-Week1-Maria-Santos.pdf",
    },
    {
      slug: "scenario-war-maria-week2",
      weekStart: "2026-11-09",
      weekEnd: "2026-11-15",
      status: "approved" as const,
      summary:
        "Cleaned the customer contact list, updated the service request tracker, and prepared charts for the operations meeting. Coordinated with the accounting team to resolve missing invoice numbers.",
      skills: "Data cleaning, Excel charts, and cross-team coordination.",
      submittedAt: timestamp("2026-11-16T02:00:00.000Z"),
      reviewedAt: timestamp("2026-11-17T03:00:00.000Z"),
      reviewFeedback: "Approved. The invoice reconciliation notes were clear.",
      fileSlug: "scenario-war-maria-week2",
      filename: "WAR-Week2-Maria-Santos.pdf",
    },
    {
      slug: "scenario-war-maria-week3",
      weekStart: "2026-11-16",
      weekEnd: "2026-11-22",
      status: "approved" as const,
      summary:
        "Completed the stock movement comparison, reviewed exception reports, and tested the updated weekly reporting template. Documented formatting issues for the product team.",
      skills: "Inventory analysis, template testing, and quality checks.",
      submittedAt: timestamp("2026-11-23T02:00:00.000Z"),
      reviewedAt: timestamp("2026-11-24T03:00:00.000Z"),
      reviewFeedback:
        "Approved. Continue adding examples to the process notes.",
      fileSlug: "scenario-war-maria-week3",
      filename: "WAR-Week3-Maria-Santos.pdf",
    },
    {
      slug: "scenario-war-maria-week4",
      weekStart: "2026-11-23",
      weekEnd: "2026-11-29",
      status: "submitted" as const,
      summary:
        "Prepared the monthly management review charts, checked the figures against the approved finance file, and documented the duplicate-entry cleanup steps for the next intern.",
      skills:
        "Data visualization, document verification, and process documentation.",
      submittedAt: timestamp("2026-11-30T02:00:00.000Z"),
      fileSlug: "scenario-war-maria-week4",
      filename: "WAR-Week4-Maria-Santos.pdf",
    },
    {
      slug: "scenario-war-maria-week5",
      weekStart: "2026-11-30",
      weekEnd: "2026-12-06",
      status: "draft" as const,
      summary:
        "Draft notes for the service desk rotation and hardware inventory week.",
      skills: "Service desk coordination and hardware inventory.",
    },
  ];

  await Promise.all(
    mariaReports.map(async (report) => {
      await upsertWeeklyReport({
        filename: report.filename,
        fileSlug: report.fileSlug,
        placementSlug: "scenario-placement-maria",
        reviewFeedback: report.reviewFeedback,
        reviewedAt: report.reviewedAt,
        reviewerId: report.reviewedAt === undefined ? undefined : adviser.id,
        skills: report.skills,
        slug: report.slug,
        status: report.status,
        studentId: student1.id,
        submittedAt: report.submittedAt,
        summary: report.summary,
        weekEnd: report.weekEnd,
        weekStart: report.weekStart,
      });
    })
  );

  const beatriceReports = [
    {
      slug: "scenario-war-beatrice-week1",
      weekStart: "2026-11-09",
      weekEnd: "2026-11-15",
      status: "approved" as const,
      summary:
        "Completed the records office orientation and learned the patient record filing guide. Encoded admission summaries for the outpatient ward and checked completeness of twenty records.",
      skills: "Health records encoding and completeness checking.",
      submittedAt: timestamp("2026-11-16T02:00:00.000Z"),
      reviewedAt: timestamp("2026-11-17T02:00:00.000Z"),
      reviewFeedback: "Approved. Keep patient identifiers covered in photos.",
      fileSlug: "scenario-war-beatrice-week1",
      filename: "WAR-Week1-Beatrice-Lim.pdf",
    },
    {
      slug: "scenario-war-beatrice-week2",
      weekStart: "2026-11-16",
      weekEnd: "2026-11-22",
      status: "approved" as const,
      summary:
        "Prepared daily census summaries and reconciled totals with the admission log. Reviewed scanned laboratory requests for legibility and endorsed incomplete forms to the receiving window.",
      skills: "Census reporting and document quality review.",
      submittedAt: timestamp("2026-11-23T02:00:00.000Z"),
      reviewedAt: timestamp("2026-11-24T02:00:00.000Z"),
      reviewFeedback: "Approved. The reconciliation table was well prepared.",
      fileSlug: "scenario-war-beatrice-week2",
      filename: "WAR-Week2-Beatrice-Lim.pdf",
    },
    {
      slug: "scenario-war-beatrice-week3",
      weekStart: "2026-11-23",
      weekEnd: "2026-11-29",
      status: "submitted" as const,
      summary:
        "Updated the active patient record master list, supported the records release window, and organized discharge folders for archiving.",
      skills: "Master list maintenance and physical records management.",
      submittedAt: timestamp("2026-11-30T02:00:00.000Z"),
      fileSlug: "scenario-war-beatrice-week3",
      filename: "WAR-Week3-Beatrice-Lim.pdf",
    },
  ];

  await Promise.all(
    beatriceReports.map(async (report) => {
      await upsertWeeklyReport({
        filename: report.filename,
        fileSlug: report.fileSlug,
        placementSlug: "scenario-placement-beatrice",
        reviewFeedback: report.reviewFeedback,
        reviewedAt: report.reviewedAt,
        reviewerId: report.reviewedAt === undefined ? undefined : adviser.id,
        skills: report.skills,
        slug: report.slug,
        status: report.status,
        studentId: student3.id,
        submittedAt: report.submittedAt,
        summary: report.summary,
        weekEnd: report.weekEnd,
        weekStart: report.weekStart,
      });
    })
  );

  const carlosWeekStarts = [
    "2026-06-01",
    "2026-06-08",
    "2026-06-15",
    "2026-06-22",
    "2026-06-29",
    "2026-07-06",
    "2026-07-13",
    "2026-07-20",
  ];

  await Promise.all(
    carlosWeekStarts.entries().map(async ([index, weekStart]) => {
      const weekEndDate = date(weekStart);
      weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 6);
      const weekEnd = weekEndDate.toISOString().slice(0, 10);
      const submittedAt = date(weekEnd);
      submittedAt.setUTCDate(submittedAt.getUTCDate() + 1);
      submittedAt.setUTCHours(2, 0, 0, 0);
      const reviewedAt = new Date(submittedAt);
      reviewedAt.setUTCDate(reviewedAt.getUTCDate() + 1);
      reviewedAt.setUTCHours(3, 0, 0, 0);

      await upsertWeeklyReport({
        filename: `WAR-Week${index + 1}-Carlos-Ramos.pdf`,
        fileSlug: `scenario-war-carlos-week${index + 1}`,
        placementSlug: "scenario-placement-carlos",
        reviewFeedback:
          "Reviewed and approved. Delivery variance explanations are clear.",
        reviewedAt,
        reviewerId: adviser.id,
        skills:
          "Dispatch coordination, shipment tracking, and operations reporting",
        slug: `scenario-war-carlos-week${index + 1}`,
        status: "approved",
        studentId: student4.id,
        submittedAt,
        summary: weekSummary(
          "Logistics Operations Intern",
          "Northstar Logistics and Freight Corporation",
          index + 1,
          "Dispatch coordination, shipment tracking, and operations reporting."
        ),
        weekEnd,
        weekStart,
      });
    })
  );

  log("Scenario: placements seeded. Seeding work records.");

  const pefFile = await upsertFile({
    filename: "Performance-Evaluation-Form-Carlos-Ramos.pdf",
    slug: "scenario-pef-carlos-final",
    uploadedById: student4.id,
  });

  const pefEvents = [
    {
      kind: "sign",
      slug: "0f4d7a1e-2d9b-4c6a-8f10-3f9b1e2c7a01",
      score: null,
      feedback: null,
      storageKey: null,
      fileSlug: null,
      createdAt: timestamp("2026-07-24T02:00:00.000Z"),
    },
    {
      kind: "upload",
      slug: "0f4d7a1e-2d9b-4c6a-8f10-3f9b1e2c7a02",
      score: null,
      feedback: null,
      storageKey: "pef/scenario/carlos-ramos-evaluation-v1.pdf",
      fileSlug: pefFile.slug,
      createdAt: timestamp("2026-07-28T02:00:00.000Z"),
    },
    {
      kind: "score",
      slug: "0f4d7a1e-2d9b-4c6a-8f10-3f9b1e2c7a03",
      score: 92,
      feedback: null,
      storageKey: null,
      fileSlug: null,
      createdAt: timestamp("2026-08-06T02:00:00.000Z"),
    },
  ];

  await Promise.all(
    pefEvents.map(async (event) => {
      await prisma.orm.public.PefEvent.upsert({
        create: {
          createdAt: event.createdAt,
          feedback: event.feedback,
          fileSlug: event.fileSlug,
          kind: event.kind,
          placementId: carlosPlacement.id,
          score: event.score,
          slug: event.slug,
          storageKey: event.storageKey,
        },
        update: {
          feedback: event.feedback,
          fileSlug: event.fileSlug,
          kind: event.kind,
          score: event.score,
          storageKey: event.storageKey,
        },
        conflictOn: ["slug"],
      });
    })
  );

  log("Scenario: work records seeded. Seeding announcements and messages.");

  const announcementSeeds = [
    {
      slug: "scenario-announcement-orientation",
      authorId: admin.id,
      title: "Pre-Deployment Orientation for 2026-2027 OJT",
      body: "All fourth-year BSIS students with confirmed placements must attend the pre-deployment orientation on September 18, 2026 at 9:00 a.m. in the Audio Visual Room, Building B. Bring your signed MOA, endorsement letter, and company acceptance form. The session covers attendance rules, safety reminders, and the weekly accomplishment report process.",
      scopeType: "system_wide" as const,
      termId: null,
      programId: null,
      yearLevel: null,
      sectionId: null,
      publishAt: timestamp("2026-09-15T01:00:00.000Z"),
      expiresAt: timestamp("2026-12-31T15:59:00.000Z"),
      requiresAcknowledgment: true,
      important: true,
    },
    {
      slug: "scenario-announcement-requirements",
      authorId: admin.id,
      title: "Submission of Signed MOA and Endorsement Letters",
      body: "Students with confirmed placements must upload the signed Memorandum of Agreement, Statement of Co-Responsibility, company acceptance form, and endorsement letter before the official start date. Incomplete pre-deployment documents will delay deployment clearance.",
      scopeType: "term" as const,
      termId: term.id,
      programId: null,
      yearLevel: null,
      sectionId: null,
      publishAt: timestamp("2026-10-01T01:00:00.000Z"),
      expiresAt: timestamp("2027-01-15T15:59:00.000Z"),
      requiresAcknowledgment: true,
      important: true,
    },
    {
      slug: "scenario-announcement-war",
      authorId: adviser.id,
      title: "Weekly Accomplishment Report Reminders",
      body: "Submit your signed weekly accomplishment report every Monday before 10:00 a.m. Use the school template and make sure your supervisor signs the daily summary. Late reports without a valid reason will be returned for correction.",
      scopeType: "section" as const,
      termId: term.id,
      programId: bsis.id,
      yearLevel: 4,
      sectionId: section.id,
      publishAt: timestamp("2026-11-09T01:00:00.000Z"),
      expiresAt: timestamp("2027-01-31T15:59:00.000Z"),
      requiresAcknowledgment: false,
      important: false,
    },
  ];

  const announcements: Awaited<
    ReturnType<typeof prisma.orm.public.Announcement.upsert>
  >[] = [];

  await Promise.all(
    announcementSeeds.map(async (seed) => {
      const announcement = await prisma.orm.public.Announcement.upsert({
        create: {
          audienceResolved: true,
          authorId: seed.authorId,
          body: seed.body,
          expiresAt: seed.expiresAt,
          important: seed.important,
          programId: seed.programId,
          publishAt: seed.publishAt,
          requiresAcknowledgment: seed.requiresAcknowledgment,
          scopeType: seed.scopeType,
          sectionId: seed.sectionId,
          slug: seed.slug,
          status: "published",
          termId: seed.termId,
          title: seed.title,
          yearLevel: seed.yearLevel,
        },
        update: {
          authorId: seed.authorId,
          body: seed.body,
          expiresAt: seed.expiresAt,
          important: seed.important,
          programId: seed.programId,
          publishAt: seed.publishAt,
          requiresAcknowledgment: seed.requiresAcknowledgment,
          scopeType: seed.scopeType,
          sectionId: seed.sectionId,
          status: "published",
          termId: seed.termId,
          title: seed.title,
          yearLevel: seed.yearLevel,
        },
        conflictOn: ["slug"],
      });

      announcements.push(announcement);
    })
  );

  const [orientation, , warReminder] = announcements;

  if (orientation !== undefined) {
    await Promise.all(
      studentUsers.slice(0, 4).map(async (entry) => {
        await prisma.orm.public.AnnouncementReceipt.upsert({
          create: {
            acknowledgedAt:
              entry.user.id === student1.id
                ? timestamp("2026-09-16T02:00:00.000Z")
                : null,
            announcementId: orientation.id,
            readAt: timestamp("2026-09-16T01:30:00.000Z"),
            userId: entry.user.id,
          },
          update: {},
          conflictOn: ["announcementId", "userId"],
        });
      })
    );
  }

  if (warReminder !== undefined) {
    await Promise.all(
      studentUsers.map(async (entry) => {
        await prisma.orm.public.AnnouncementReceipt.upsert({
          create: {
            acknowledgedAt: null,
            announcementId: warReminder.id,
            readAt:
              entry.user.id === student1.id || entry.user.id === student3.id
                ? timestamp("2026-11-10T01:00:00.000Z")
                : null,
            userId: entry.user.id,
          },
          update: {},
          conflictOn: ["announcementId", "userId"],
        });
      })
    );
  }

  const notificationSeeds: readonly {
    slug: string;
    recipientId: bigint;
    type:
      | "account_activation"
      | "correction_request"
      | "company_verification"
      | "company_suspension"
      | "employer_claim"
      | "posting_review"
      | "application"
      | "offer"
      | "external_placement"
      | "document_review"
      | "time_record_review"
      | "weekly_report_review"
      | "deadline"
      | "announcement"
      | "deployment"
      | "termination"
      | "completion"
      | "new_message";
    title: string;
    body: string;
    subjectType?: string;
    subjectId?: bigint;
    subjectSlug?: string;
    isRead: boolean;
    createdAt: Date;
  }[] = [
    {
      slug: "scenario-notice-admin-registration",
      recipientId: admin.id,
      type: "company_verification",
      title: "Registration request assigned: Santos, Cruz & Associates CPAs",
      body: "The auditor is reviewing the submitted business permit, registration, and proof of authority.",
      subjectType: "company",
      subjectId: companyData("santos-cruz-associates").id,
      subjectSlug: "santos-cruz-associates",
      isRead: false,
      createdAt: timestamp("2026-12-18T03:05:00.000Z"),
    },
    {
      slug: "scenario-notice-admin-posting",
      recipientId: admin.id,
      type: "posting_review",
      title: "Posting awaiting review: Accounting Intern",
      body: "Santos, Cruz & Associates CPAs submitted a new posting for admin review.",
      subjectType: "posting",
      subjectId: postingData("scenario-posting-accounting").id,
      subjectSlug: "scenario-posting-accounting",
      isRead: false,
      createdAt: timestamp("2026-12-19T02:00:00.000Z"),
    },
    {
      slug: "scenario-notice-auditor-registration",
      recipientId: auditor.id,
      type: "company_verification",
      title: "Registration review: Santos, Cruz & Associates CPAs",
      body: "The company has submitted four registration documents for verification. Review the permit and proof of authority.",
      subjectType: "company",
      subjectId: companyData("santos-cruz-associates").id,
      subjectSlug: "santos-cruz-associates",
      isRead: false,
      createdAt: timestamp("2026-12-18T03:10:00.000Z"),
    },
    {
      slug: "scenario-notice-adviser-war",
      recipientId: adviser.id,
      type: "weekly_report_review",
      title: "Weekly report submitted by Maria Angelica Santos",
      body: "Week 4 accomplishment report is waiting for review.",
      subjectType: "weekly_report",
      subjectSlug: "scenario-war-maria-week4",
      isRead: false,
      createdAt: timestamp("2026-11-30T02:05:00.000Z"),
    },
    {
      slug: "scenario-notice-adviser-narrative",
      recipientId: adviser.id,
      type: "document_review",
      title: "Narrative report submitted by Carlos Gabriel Ramos",
      body: "The revised narrative report for his Northstar Logistics placement is ready for review.",
      subjectType: "document_submission",
      subjectSlug: "scenario-submission-carlos-narrative",
      isRead: false,
      createdAt: timestamp("2026-12-18T02:05:00.000Z"),
    },
    {
      slug: "scenario-notice-adviser-external",
      recipientId: adviser.id,
      type: "external_placement",
      title: "External placement request from Ana Patricia Cruz",
      body: "Ana Patricia Cruz requested approval for an external placement at Northstar Logistics and Freight Corporation.",
      subjectType: "external_placement_request",
      subjectSlug: "scenario-external-student5",
      isRead: false,
      createdAt: timestamp("2026-12-22T03:05:00.000Z"),
    },
    {
      slug: "scenario-notice-employer-application",
      recipientId: employer1.id,
      type: "application",
      title: "New application for Junior Data Analyst Intern",
      body: "Ana Patricia Cruz submitted an application for the Junior Data Analyst Intern posting.",
      subjectType: "application",
      subjectSlug: "scenario-application-student5-data",
      isRead: false,
      createdAt: timestamp("2026-12-15T02:05:00.000Z"),
    },
    {
      slug: "scenario-notice-employer-reschedule",
      recipientId: employer1.id,
      type: "application",
      title: "Interview reschedule requested by Juan Miguel Dela Cruz",
      body: "Juan Miguel Dela Cruz requested to move the panel interview to January 8.",
      subjectType: "application",
      subjectSlug: "scenario-application-juan-data",
      isRead: false,
      createdAt: timestamp("2026-12-28T02:05:00.000Z"),
    },
    {
      slug: "scenario-notice-employer-offer",
      recipientId: employer1.id,
      type: "offer",
      title: "Maria Angelica Santos accepted the offer",
      body: "The Junior Data Analyst Intern offer was accepted and your operational tasks are ready.",
      subjectType: "application",
      subjectSlug: "scenario-application-maria-data",
      isRead: true,
      createdAt: timestamp("2026-10-07T03:05:00.000Z"),
    },
    {
      slug: "scenario-notice-maria-war",
      recipientId: student1.id,
      type: "weekly_report_review",
      title: "Your Week 3 weekly report was approved",
      body: "Ma. Elena Bautista approved your weekly accomplishment report for November 16 to November 22.",
      subjectType: "weekly_report",
      subjectSlug: "scenario-war-maria-week3",
      isRead: true,
      createdAt: timestamp("2026-11-24T03:05:00.000Z"),
    },
    {
      slug: "scenario-notice-maria-time",
      recipientId: student1.id,
      type: "time_record_review",
      title: "Time record needs revision",
      body: "Your December 7 time record was returned. Correct the time out and resubmit.",
      subjectType: "time_record",
      isRead: false,
      createdAt: timestamp("2026-12-08T02:00:00.000Z"),
    },
    {
      slug: "scenario-notice-maria-message",
      recipientId: student1.id,
      type: "new_message",
      title: "New message from Marco Antonio Reyes",
      body: "Please bring the signed MOA and your school ID on your first day.",
      subjectType: "thread",
      subjectSlug: "scenario-thread-maria-employer",
      isRead: false,
      createdAt: timestamp("2026-10-28T03:00:00.000Z"),
    },
    {
      slug: "scenario-notice-maria-deadline",
      recipientId: student1.id,
      type: "deadline",
      title: "Weekly report due this Monday",
      body: "Submit your signed weekly accomplishment report for November 30 to December 6 before 10:00 a.m.",
      subjectType: "placement",
      subjectSlug: "scenario-placement-maria",
      isRead: false,
      createdAt: timestamp("2026-12-04T01:00:00.000Z"),
    },
    {
      slug: "scenario-notice-juan-offer",
      recipientId: student2.id,
      type: "offer",
      title: "Offer from Northstar Logistics and Freight Corporation",
      body: "You received an offer for the Logistics Operations Intern position. Review the terms and respond before January 8.",
      subjectType: "application",
      subjectSlug: "scenario-application-juan-logistics",
      isRead: false,
      createdAt: timestamp("2026-12-20T02:05:00.000Z"),
    },
    {
      slug: "scenario-notice-juan-interview",
      recipientId: student2.id,
      type: "deadline",
      title: "Interview scheduled with Primera Digital Solutions Inc.",
      body: "Your onsite panel interview is scheduled for January 6 at 9:00 a.m. at the Bocaue office.",
      subjectType: "application",
      subjectSlug: "scenario-application-juan-data",
      isRead: true,
      createdAt: timestamp("2026-12-20T03:00:00.000Z"),
    },
    {
      slug: "scenario-notice-beatrice-deployment",
      recipientId: student3.id,
      type: "deployment",
      title: "Deployment confirmed at Bulacan Community Medical Center",
      body: "Report to the Medical Records office on November 10 at 7:30 a.m. Bring your school ID and signed MOA.",
      subjectType: "placement",
      subjectSlug: "scenario-placement-beatrice",
      isRead: true,
      createdAt: timestamp("2026-11-04T02:00:00.000Z"),
    },
    {
      slug: "scenario-notice-beatrice-doc",
      recipientId: student3.id,
      type: "document_review",
      title: "Pre-deployment documents approved",
      body: "Your signed MOA, SCR, endorsement letter, and company acceptance form were approved.",
      subjectType: "placement",
      subjectSlug: "scenario-placement-beatrice",
      isRead: true,
      createdAt: timestamp("2026-11-03T02:05:00.000Z"),
    },
    {
      slug: "scenario-notice-carlos-return",
      recipientId: student4.id,
      type: "document_review",
      title: "Narrative report returned for revision",
      body: "Ma. Elena Bautista asked you to add dispatch documentation examples and the supervisor sign-off.",
      subjectType: "document_submission",
      subjectSlug: "scenario-submission-carlos-narrative",
      isRead: true,
      createdAt: timestamp("2026-12-10T02:05:00.000Z"),
    },
    {
      slug: "scenario-notice-carlos-pef",
      recipientId: student4.id,
      type: "completion",
      title: "Performance evaluation score recorded",
      body: "Your supervisor evaluation was scored 92. Prepare your narrative report for adviser review.",
      subjectType: "placement",
      subjectSlug: "scenario-placement-carlos",
      isRead: false,
      createdAt: timestamp("2026-08-06T02:05:00.000Z"),
    },
  ];

  await Promise.all(
    notificationSeeds.map(async (notice) => {
      await prisma.orm.public.Notification.upsert({
        create: {
          body: notice.body,
          createdAt: notice.createdAt,
          isRead: notice.isRead,
          notificationType: notice.type,
          readAt: notice.isRead
            ? new Date(notice.createdAt.getTime() + 3_600_000)
            : null,
          recipientId: notice.recipientId,
          slug: notice.slug,
          subjectId: notice.subjectId ?? null,
          subjectSlug: notice.subjectSlug ?? null,
          subjectType: notice.subjectType ?? null,
          title: notice.title,
          updatedAt: notice.createdAt,
        },
        update: {
          body: notice.body,
          isRead: notice.isRead,
          readAt: notice.isRead
            ? new Date(notice.createdAt.getTime() + 3_600_000)
            : null,
          title: notice.title,
        },
        conflictOn: ["slug"],
      });
    })
  );

  const mariaWeek4Report = await prisma.orm.public.WeeklyReport.where({
    slug: "scenario-war-maria-week4",
  }).firstOrThrow();

  const threadSeeds = [
    {
      slug: "scenario-thread-maria-employer",
      subjectType: "internship_application" as const,
      subjectId: applicationData("scenario-application-maria-data").id,
      subjectSlug: "scenario-application-maria-data",
      title: "Onboarding questions for Junior Data Analyst Intern",
      createdById: student1.id,
      participants: [
        { userId: student1.id, role: "student" as const },
        { userId: employer1.id, role: "company_representative" as const },
      ],
      messages: [
        {
          slug: "scenario-message-maria-employer-1",
          senderId: student1.id,
          body: "Good morning, Mr. Reyes. Should I bring the signed MOA and my school ID on my first day?",
          createdAt: timestamp("2026-10-28T02:00:00.000Z"),
        },
        {
          slug: "scenario-message-maria-employer-2",
          senderId: employer1.id,
          body: "Good morning, Maria. Yes, please bring the signed MOA, your school ID, and one valid ID. Report to the 2nd floor reception at 8:00 a.m. on November 3.",
          createdAt: timestamp("2026-10-28T03:00:00.000Z"),
        },
        {
          slug: "scenario-message-maria-employer-3",
          senderId: student1.id,
          body: "Thank you, sir. I will be there before 8:00 a.m.",
          createdAt: timestamp("2026-10-28T03:20:00.000Z"),
        },
      ],
    },
    {
      slug: "scenario-thread-maria-adviser",
      subjectType: "weekly_report" as const,
      subjectId: mariaWeek4Report.id,
      subjectSlug: "scenario-war-maria-week4",
      title: "Week 4 weekly accomplishment report",
      createdById: adviser.id,
      participants: [
        { userId: student1.id, role: "student" as const },
        { userId: adviser.id, role: "adviser" as const },
      ],
      messages: [
        {
          slug: "scenario-message-maria-adviser-1",
          senderId: adviser.id,
          body: "Maria, please make sure the supervisor signs each day before you upload the Week 4 report.",
          createdAt: timestamp("2026-11-29T02:00:00.000Z"),
        },
        {
          slug: "scenario-message-maria-adviser-2",
          senderId: student1.id,
          body: "Yes, Ma'am. Mr. Reyes signed the report yesterday and I uploaded it this morning.",
          createdAt: timestamp("2026-11-30T02:15:00.000Z"),
        },
      ],
    },
    {
      slug: "scenario-thread-auditor-cpas",
      subjectType: "company_verification" as const,
      subjectId: companyData("santos-cruz-associates").id,
      subjectSlug: "santos-cruz-associates",
      title: "Additional document for Santos, Cruz & Associates CPAs",
      createdById: auditor.id,
      participants: [
        { userId: employer4.id, role: "company_representative" as const },
        { userId: auditor.id, role: "auditor" as const },
      ],
      messages: [
        {
          slug: "scenario-message-auditor-cpas-1",
          senderId: auditor.id,
          body: "Good afternoon, Atty. Ramos. We are reviewing the registration documents of Santos, Cruz & Associates CPAs. Please confirm if the proof of authority was signed by all partners.",
          createdAt: timestamp("2026-12-22T02:00:00.000Z"),
        },
        {
          slug: "scenario-message-auditor-cpas-2",
          senderId: employer4.id,
          body: "Good afternoon, Ms. Garcia. Yes, the authority letter was signed by all three partners. I can upload the board resolution if you need it.",
          createdAt: timestamp("2026-12-22T02:40:00.000Z"),
        },
      ],
    },
  ];

  await Promise.all(
    threadSeeds.map(async (threadSeed) => {
      const thread = await prisma.orm.public.CommunicationThread.upsert({
        create: {
          createdById: threadSeed.createdById,
          slug: threadSeed.slug,
          status: "open",
          subjectId: threadSeed.subjectId,
          subjectSlug: threadSeed.subjectSlug,
          subjectType: threadSeed.subjectType,
          title: threadSeed.title,
        },
        update: {
          status: "open",
          subjectId: threadSeed.subjectId,
          subjectSlug: threadSeed.subjectSlug,
          title: threadSeed.title,
        },
        conflictOn: ["slug"],
      });

      await Promise.all(
        threadSeed.participants.map(async (participant) => {
          await prisma.orm.public.ThreadParticipant.upsert({
            create: {
              participantRole: participant.role,
              threadId: thread.id,
              userId: participant.userId,
            },
            update: { participantRole: participant.role },
            conflictOn: ["threadId", "userId"],
          });
        })
      );

      await Promise.all(
        threadSeed.messages.map(async (message) => {
          await prisma.orm.public.ThreadMessage.upsert({
            create: {
              body: message.body,
              createdAt: message.createdAt,
              senderId: message.senderId,
              slug: message.slug,
              threadId: thread.id,
            },
            update: { body: message.body },
            conflictOn: ["slug"],
          });
        })
      );
    })
  );

  await prisma.orm.public.StudentBookmark.upsert({
    create: {
      createdAt: timestamp("2026-09-08T02:00:00.000Z"),
      postingId: postingData("scenario-posting-logistics").id,
      studentId: student2.id,
    },
    update: {},
    conflictOn: ["studentId", "postingId"],
  });

  await prisma.orm.public.StudentBookmark.upsert({
    create: {
      createdAt: timestamp("2026-10-16T02:00:00.000Z"),
      postingId: postingData("scenario-posting-qa").id,
      studentId: student1.id,
    },
    update: {},
    conflictOn: ["studentId", "postingId"],
  });

  const savedSearchSeeds = [
    {
      studentId: student1.id,
      name: "Data roles in Bocaue",
      filters: json({
        location: "Bocaue, Bulacan",
        query: "data",
        workArrangement: "onsite",
      }),
    },
    {
      studentId: student2.id,
      name: "Logistics roles in Marilao",
      filters: json({
        location: "Marilao, Bulacan",
        query: "logistics",
        workArrangement: "onsite",
      }),
    },
    {
      studentId: student3.id,
      name: "Health records roles",
      filters: json({ query: "health information", workArrangement: "onsite" }),
    },
  ];

  await Promise.all(
    savedSearchSeeds.map(async (saved) => {
      const existing = await prisma.orm.public.StudentSavedSearch.where({
        name: saved.name,
        studentId: saved.studentId,
      }).first();

      if (existing === null) {
        await prisma.orm.public.StudentSavedSearch.create({
          createdAt: timestamp("2026-10-20T02:00:00.000Z"),
          filters: saved.filters,
          name: saved.name,
          studentId: saved.studentId,
          updatedAt: timestamp("2026-10-20T02:00:00.000Z"),
        });
      }
    })
  );

  const correctionEvidence = await upsertFile({
    filename: "Birth-Certificate-Excerpt-Maria-Santos.pdf",
    slug: "scenario-correction-evidence-maria",
    uploadedById: student1.id,
  });

  await prisma.orm.public.AccountCorrectionRequest.upsert({
    create: {
      createdAt: timestamp("2026-12-10T02:00:00.000Z"),
      evidenceFileId: correctionEvidence.id,
      previousValues: json({ birthday: "2004-03-12" }),
      proposedChanges: json({ birthday: "2004-03-15" }),
      reason:
        "The month and day of my birth date were swapped in my student record. My birth certificate shows March 15, 2004.",
      recordVersion: 1,
      requesterId: student1.id,
      slug: "scenario-correction-maria-birthday",
      status: "pending",
      targetUserId: student1.id,
    },
    update: {
      proposedChanges: json({ birthday: "2004-03-15" }),
      reason:
        "The month and day of my birth date were swapped in my student record. My birth certificate shows March 15, 2004.",
      status: "pending",
    },
    conflictOn: ["slug"],
  });

  await prisma.orm.public.PrivacyRequest.upsert({
    create: {
      createdAt: timestamp("2026-12-12T03:00:00.000Z"),
      description:
        "I would like a copy of my application history, interview schedule, and consent records from the portal.",
      handlerId: admin.id,
      requesterId: student2.id,
      requestType: "access",
      slug: "scenario-privacy-juan-access",
      status: "under_review",
    },
    update: {
      description:
        "I would like a copy of my application history, interview schedule, and consent records from the portal.",
      handlerId: admin.id,
      status: "under_review",
    },
    conflictOn: ["slug"],
  });

  const mariaWeek1Report = await prisma.orm.public.WeeklyReport.where({
    slug: "scenario-war-maria-week1",
  }).firstOrThrow();

  const auditSeeds = [
    {
      action: "company.verified",
      actorId: auditor.id,
      actorRole: "auditor",
      entityType: "company",
      entityId: companyData("scenario-company").id,
      entitySlug: "scenario-company",
      newValues: json({ status: "verified" }),
      createdAt: timestamp("2026-06-18T02:05:00.000Z"),
    },
    {
      action: "posting.published",
      actorId: auditor.id,
      actorRole: "auditor",
      entityType: "posting",
      entityId: postingData("scenario-posting").id,
      entitySlug: "scenario-posting",
      newValues: json({ status: "published" }),
      createdAt: timestamp("2026-06-20T02:05:00.000Z"),
    },
    {
      action: "application.submitted",
      actorId: student1.id,
      actorRole: "student",
      entityType: "application",
      entityId: applicationData("scenario-application-maria-data").id,
      entitySlug: "scenario-application-maria-data",
      newValues: json({ status: "submitted" }),
      createdAt: timestamp("2026-09-28T02:16:00.000Z"),
    },
    {
      action: "offer.accepted",
      actorId: student1.id,
      actorRole: "student",
      entityType: "offer",
      entityId: applicationData("scenario-application-maria-data").id,
      entitySlug: "scenario-offer-maria",
      newValues: json({ status: "accepted" }),
      createdAt: timestamp("2026-10-07T03:01:00.000Z"),
    },
    {
      action: "placement.deployed",
      actorId: adviser.id,
      actorRole: "adviser",
      entityType: "placement",
      entityId: mariaPlacement.id,
      entitySlug: "scenario-placement-maria",
      newValues: json({ status: "active" }),
      createdAt: timestamp("2026-11-03T00:31:00.000Z"),
    },
    {
      action: "weekly_report.approved",
      actorId: adviser.id,
      actorRole: "adviser",
      entityType: "weekly_report",
      entityId: mariaWeek1Report.id,
      entitySlug: "scenario-war-maria-week1",
      newValues: json({ status: "approved" }),
      createdAt: timestamp("2026-11-10T03:01:00.000Z"),
    },
  ];

  await Promise.all(
    auditSeeds.map(async (audit) => {
      const existing = await prisma.orm.public.AuditLog.where({
        action: audit.action,
        entitySlug: audit.entitySlug,
        entityType: audit.entityType,
      }).first();

      if (existing === null) {
        await prisma.orm.public.AuditLog.create({
          action: audit.action,
          actorId: audit.actorId,
          actorRole: audit.actorRole,
          createdAt: audit.createdAt,
          entityId: audit.entityId,
          entitySlug: audit.entitySlug,
          entityType: audit.entityType,
          newValues: audit.newValues,
        });
      }
    })
  );

  log("Scenario: data seeded.");

  return {
    adviser,
    auditor,
    company: companyData("scenario-company"),
    employer: employer1,
    enrollment: enrollmentOf(student1.id),
    institution,
    posting: postingData("scenario-posting"),
    program: bsis,
    section,
    student: student1,
    student2,
    student3,
    student4,
    student5,
    student6,
    term,
  };
};

export const syncScenarioRequirementSubmissions = async (prisma: Database) => {
  const placementSlugs = [
    "scenario-placement-maria",
    "scenario-placement-beatrice",
    "scenario-placement-carlos",
  ];

  const placements = await prisma.orm.public.Placement.where((p) =>
    p.slug.in(placementSlugs)
  )
    .include("enrollment")
    .include("student", (s) => s.select("id", "name", "surname"))
    .all();

  await Promise.all(
    placements.map(async (placement) => {
      const { enrollment } = placement;

      if (enrollment === null) {
        return;
      }

      const requirements = await prisma.orm.public.Requirement.where((r) =>
        and(
          r.isCurrent.eq(true),
          r.isRequired.eq(true),
          r.stage.eq("pre_deployment"),
          r.status.eq("active"),
          or(r.scopeTermId.eq(null), r.scopeTermId.eq(enrollment.termId)),
          or(
            r.scopeProgramId.eq(null),
            r.scopeProgramId.eq(enrollment.programId)
          ),
          or(
            r.scopeYearLevel.eq(null),
            r.scopeYearLevel.eq(enrollment.yearLevel)
          ),
          enrollment.sectionId === null
            ? r.scopeSectionId.eq(null)
            : or(
                r.scopeSectionId.eq(null),
                r.scopeSectionId.eq(enrollment.sectionId)
              ),
          not(r.slug.like("clearance-folder-%"))
        )
      ).all();

      const existing = await prisma.orm.public.DocumentSubmission.where({
        placementId: placement.id,
        studentId: placement.studentId,
      }).all();

      const submissionByRequirement = new Map(
        existing.map((submission) => [submission.requirementId, submission])
      );

      await Promise.all(
        requirements.map(async (requirement) => {
          const current = submissionByRequirement.get(requirement.id);

          if (
            current !== undefined &&
            current.status === "approved" &&
            current.approvedVersionId !== null
          ) {
            return;
          }

          const slug = `scenario-clearance-${placement.slug}-${requirement.slug}`;
          const fileSlug = `scenario-clearance-file-${placement.slug}-${requirement.slug}`;

          const file = await prisma.orm.public.File.upsert({
            create: {
              checksumSha256: createHash("sha256")
                .update(fileSlug)
                .digest("hex"),
              mimeType: "application/pdf",
              originalFilename: `${requirement.name.replaceAll(/[^A-Za-z0-9]+/gu, "-")}-${placement.student?.surname ?? ""}.pdf`,
              scanStatus: "clean",
              sizeBytes: 196_400n,
              slug: fileSlug,
              storageKey: `seed/scenario/${fileSlug}/document.pdf`,
              uploadedById: placement.studentId,
              visibility: "private",
            },
            update: {
              scanStatus: "clean",
            },
            conflictOn: ["slug"],
          });

          const submission = await prisma.orm.public.DocumentSubmission.upsert({
            create: {
              dueDate: day("2026-10-30"),
              placementId: placement.id,
              requirementId: requirement.id,
              reviewFeedback: "Reviewed and approved for deployment clearance.",
              reviewedAt: timestamp("2026-10-23T02:00:00.000Z"),
              status: "approved",
              studentId: placement.studentId,
              slug,
              submittedAt: timestamp("2026-10-20T02:00:00.000Z"),
            },
            update: {
              reviewFeedback: "Reviewed and approved for deployment clearance.",
              reviewedAt: timestamp("2026-10-23T02:00:00.000Z"),
              status: "approved",
              submittedAt: timestamp("2026-10-20T02:00:00.000Z"),
            },
            conflictOn: ["slug"],
          });

          const version =
            await prisma.orm.public.DocumentSubmissionVersion.upsert({
              create: {
                createdAt: timestamp("2026-10-20T02:00:00.000Z"),
                fileId: file.id,
                isCurrent: true,
                slug: `${slug}-v1`,
                submissionId: submission.id,
                submissionNotes: "Submitted for deployment clearance.",
                uploadedById: placement.studentId,
                versionNo: 1,
              },
              update: {
                fileId: file.id,
                isCurrent: true,
                submissionId: submission.id,
                uploadedById: placement.studentId,
              },
              conflictOn: ["slug"],
            });

          await prisma.orm.public.DocumentSubmission.where({
            id: submission.id,
          }).updateFirst({
            approvedVersionId: version.id,
          });
        })
      );
    })
  );
};
