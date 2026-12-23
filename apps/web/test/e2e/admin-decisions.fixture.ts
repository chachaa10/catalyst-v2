import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";

import { guardE2eDatabase } from "./env";

export const DEC_STUDENT_NAME = "Dec Student";
export const DEC_DATA_APPROVE_DETAILS = "Dec approve data request details";
export const DEC_DATA_REJECT_DETAILS = "Dec reject data request details";
export const DEC_COMPANY_APPROVE_NAME = "Dec Approve Company";
export const DEC_COMPANY_REJECT_NAME = "Dec Reject Company";
export const DEC_COMPANY_REVOKE_NAME = "Dec Revoke Company";
export const DEC_EMPLOYER_APPROVE_NAME = "Dec Employer Alpha";
export const DEC_EMPLOYER_REJECT_NAME = "Dec Employer Beta";
export const DEC_EMPLOYER_REVOKE_NAME = "Dec Employer Gamma";
export const DEC_MANAGER_ALPHA_NAME = "Dec Manager Alpha";
export const DEC_MANAGER_BETA_NAME = "Dec Manager Beta";
export const DEC_CASE_ASSIGN_NAME = "Dec Assign Company";
export const DEC_CASE_REOPEN_NAME = "Dec Reopen Company";

const companyFields = (input: {
  institutionId: bigint;
  name: string;
  slug: string;
  status: "pending_verification" | "rejected" | "verified";
  statusReason: string | null;
  employerUserId: bigint | null;
}) => ({
  address: "1 Decisive Street, Manila",
  archivedAt: null,
  assignedManagerId: null,
  contactEmail: `${input.slug}@catalyst.seed`,
  contactPhone: "0201234567",
  employerUserId: input.employerUserId,
  industry: "Decisions testing",
  institutionId: input.institutionId,
  registeredName: input.name,
  slug: input.slug,
  source: "employer_registered" as const,
  status: input.status,
  statusReason: input.statusReason,
});

const userFields = (input: {
  email: string;
  givenName: string;
  institutionId: bigint;
  role: "auditor" | "company_representative" | "student";
  slug: string;
  surname: string;
}) => ({
  archivedAt: null,
  banned: false,
  email: input.email,
  emailVerified: true,
  givenName: input.givenName,
  institutionId: input.institutionId,
  mustChangePassword: false,
  name: deriveDisplayName({
    givenName: input.givenName,
    surname: input.surname,
  }),
  role: input.role,
  slug: input.slug,
  status: "active" as const,
  surname: input.surname,
});

export const seedAdminDecisionsFixture = async (databaseUrl: string) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  try {
    const institution = await db.institution.findUniqueOrThrow({
      where: { slug: "main" },
    });

    const admin = await db.user.findUniqueOrThrow({
      where: { slug: "e2e-admin" },
    });

    const studentFields = userFields({
      email: "dec.student@catalyst.seed",
      givenName: "Dec",
      institutionId: institution.id,
      role: "student",
      slug: "dec-student",
      surname: "Student",
    });

    const student = await db.user.upsert({
      where: { slug: studentFields.slug },
      create: studentFields,
      update: studentFields,
    });

    await db.studentProfile.upsert({
      where: { userId: student.id },
      create: { studentId: "20530001", userId: student.id },
      update: { studentId: "20530001" },
    });

    const employerFor = async (input: {
      email: string;
      givenName: string;
      slug: string;
      surname: string;
    }) => {
      const fields = userFields({
        email: input.email,
        givenName: input.givenName,
        institutionId: institution.id,
        role: "company_representative",
        slug: input.slug,
        surname: input.surname,
      });

      return await db.user.upsert({
        where: { slug: fields.slug },
        create: fields,
        update: fields,
      });
    };

    const employerApprove = await employerFor({
      email: "dec.employer.alpha@catalyst.seed",
      givenName: "Dec",
      slug: "dec-employer-approve",
      surname: "Employer Alpha",
    });

    const employerReject = await employerFor({
      email: "dec.employer.beta@catalyst.seed",
      givenName: "Dec",
      slug: "dec-employer-reject",
      surname: "Employer Beta",
    });

    const employerRevoke = await employerFor({
      email: "dec.employer.gamma@catalyst.seed",
      givenName: "Dec",
      slug: "dec-employer-revoke",
      surname: "Employer Gamma",
    });

    const managerFor = async (input: {
      email: string;
      slug: string;
      surname: string;
    }) => {
      const fields = userFields({
        email: input.email,
        givenName: "Dec",
        institutionId: institution.id,
        role: "auditor",
        slug: input.slug,
        surname: input.surname,
      });

      return await db.user.upsert({
        where: { slug: fields.slug },
        create: fields,
        update: fields,
      });
    };

    await managerFor({
      email: "dec.manager.alpha@catalyst.seed",
      slug: "dec-manager-alpha",
      surname: "Manager Alpha",
    });
    await managerFor({
      email: "dec.manager.beta@catalyst.seed",
      slug: "dec-manager-beta",
      surname: "Manager Beta",
    });

    const proofFile = await db.file.upsert({
      where: { slug: "dec-proof-file" },
      create: {
        mimeType: "text/plain",
        originalFilename: "dec-proof.txt",
        sizeBytes: 12n,
        slug: "dec-proof-file",
        storageKey: "e2e/dec-proof-file.txt",
        uploadedById: admin.id,
      },
      update: {
        mimeType: "text/plain",
        originalFilename: "dec-proof.txt",
        storageKey: "e2e/dec-proof-file.txt",
        uploadedById: admin.id,
      },
    });

    const pendingRequest = (input: {
      description: string;
      requestType: "access" | "correction";
      slug: string;
    }) => ({
      decidedAt: null,
      decisionReason: null,
      description: input.description,
      handlerId: null,
      requestType: input.requestType,
      requesterId: student.id,
      slug: input.slug,
      status: "pending" as const,
    });

    await Promise.all(
      [
        pendingRequest({
          description: DEC_DATA_APPROVE_DETAILS,
          requestType: "access",
          slug: "dec-data-approve",
        }),
        pendingRequest({
          description: DEC_DATA_REJECT_DETAILS,
          requestType: "correction",
          slug: "dec-data-reject",
        }),
      ].map(
        async (request) =>
          await db.privacyRequest.upsert({
            where: { slug: request.slug },
            create: request,
            update: request,
          })
      )
    );

    const companyFor = async (input: {
      employerUserId: bigint | null;
      name: string;
      slug: string;
      status: "pending_verification" | "rejected" | "verified";
      statusReason: string | null;
    }) => {
      const fields = companyFields({
        employerUserId: input.employerUserId,
        institutionId: institution.id,
        name: input.name,
        slug: input.slug,
        status: input.status,
        statusReason: input.statusReason,
      });

      return await db.company.upsert({
        where: { slug: fields.slug },
        create: fields,
        update: fields,
      });
    };

    const companyApprove = await companyFor({
      employerUserId: null,
      name: DEC_COMPANY_APPROVE_NAME,
      slug: "dec-comp-approve",
      status: "pending_verification",
      statusReason: null,
    });

    const companyReject = await companyFor({
      employerUserId: null,
      name: DEC_COMPANY_REJECT_NAME,
      slug: "dec-comp-reject",
      status: "pending_verification",
      statusReason: null,
    });

    const companyRevoke = await companyFor({
      employerUserId: employerRevoke.id,
      name: DEC_COMPANY_REVOKE_NAME,
      slug: "dec-comp-revoke",
      status: "verified",
      statusReason: null,
    });

    await companyFor({
      employerUserId: null,
      name: DEC_CASE_ASSIGN_NAME,
      slug: "dec-case-assign",
      status: "pending_verification",
      statusReason: null,
    });
    await companyFor({
      employerUserId: null,
      name: DEC_CASE_REOPEN_NAME,
      slug: "dec-case-reopen",
      status: "rejected",
      statusReason: "Dec seeded rejection reason.",
    });

    const claimFor = async (input: {
      claimantId: bigint;
      companyId: bigint;
      slug: string;
      status: "approved" | "pending";
    }) => {
      const decided = input.status === "approved";

      const fields = {
        claimantId: input.claimantId,
        companyId: input.companyId,
        decidedAt: decided ? new Date("2053-01-15T00:00:00.000Z") : null,
        proofFileId: proofFile.id,
        reviewReason: decided ? "Dec seeded active membership." : null,
        reviewerId: decided ? admin.id : null,
        slug: input.slug,
        status: input.status,
      };

      return await db.employerClaim.upsert({
        where: { slug: fields.slug },
        create: fields,
        update: fields,
      });
    };

    await claimFor({
      claimantId: employerApprove.id,
      companyId: companyApprove.id,
      slug: "dec-mem-approve",
      status: "pending",
    });
    await claimFor({
      claimantId: employerReject.id,
      companyId: companyReject.id,
      slug: "dec-mem-reject",
      status: "pending",
    });
    await claimFor({
      claimantId: employerRevoke.id,
      companyId: companyRevoke.id,
      slug: "dec-mem-revoke",
      status: "approved",
    });
  } finally {
    await db.$disconnect();
  }
};
