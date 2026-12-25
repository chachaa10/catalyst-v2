import { readFileSync } from "node:fs";

import { createAppLayer } from "@catalyst-v2/core/layers";
import { listCompanyDirectory } from "@catalyst-v2/core/organizations";
import {
  decideRegistration,
  enqueueProposal,
  registrationDesk,
  registrationReview,
  resolveDuplicate,
  saveRegistration,
  updateVerification,
  verificationQueue,
} from "@catalyst-v2/core/verification";
import type { Actor } from "@core/shared/actor";
import { createPrismaClient } from "@db/index";
import { ManagedRuntime } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { testDatabaseUrl } from "./env";

const db = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
const runtime = ManagedRuntime.make(createAppLayer(db));
const run = runtime.runPromise;

const image = (index: number) =>
  readFileSync(
    new URL(`../registration-${index}.jpg`, import.meta.url)
  ).toString("base64");

const fields = {
  companyName: "Cedar Works",
  registrationNumber: "CW123",
  industry: "Design",
  organizationType: "Corporation",
  city: "Manila",
  province: "Metro Manila",
  address: "11 Road",
  contactPhone: "12345",
  contactEmail: "cedar@example.org",
  fullName: "Jo Yu",
  jobTitle: "Director",
  branches: "East\nWest",
  business: image(1),
  authority: image(1),
};

const fixture = async (prefix: string) => {
  const institution = await db.institution.create({
    data: { name: prefix, slug: prefix },
  });

  const institutionId = String(institution.id);

  const user = async <
    R extends "auditor" | "student" | "admin" | "company_representative",
  >(
    key: string,
    role: R
  ) => {
    const slug = `${prefix}-${key}`;

    const row = await db.user.create({
      data: {
        email: `${slug}@example.org`,
        givenName: slug,
        institutionId: institution.id,
        name: slug,
        role,
        slug,
        status: "active",
        surname: slug,
      },
    });

    return {
      assignmentId: slug,
      role,
      scopeId: institutionId,
      scopeType: "institution" as const,
      userId: String(row.id),
    };
  };

  return {
    auditor: await user("auditor", "auditor"),
    rep: await user("rep", "company_representative"),
    repTwo: await user("rep-two", "company_representative"),
    student: await user("student", "student"),
    studentTwo: await user("student-two", "student"),
    institution,
    institutionId,
    user,
  };
};

const submitRegistration = async (
  actor: Actor,
  overrides: Record<string, string> = {}
) => {
  const input = { ...fields, ...overrides };
  const search = input.companyName.split(" ")[0] ?? input.companyName;
  await run(registrationDesk(actor, search));

  const reference = await run(
    saveRegistration(actor, { search, declared: true, fields: input })
  );

  if (reference === null) {
    throw new Error("Registration was not saved");
  }

  return { input, reference };
};

const setupProposal = async (input: {
  actor: Actor;
  companyOverrides?: Record<string, string>;
  institutionId: bigint;
  reference: string;
}) => {
  const actorId = BigInt(input.actor.userId);
  const overrides = input.companyOverrides ?? {};

  const company = await db.company.create({
    data: {
      address: overrides["address"] ?? "11 Road",
      contactEmail: overrides["contactEmail"] ?? "cedar@example.org",
      contactPhone: "12345",
      industry: overrides["industry"] ?? "Design",
      institutionId: input.institutionId,
      registeredName: overrides["companyName"] ?? "Cedar Works",
      registrationNumber: overrides["registrationNumber"] ?? "CW123",
      slug: `${input.reference}-company`,
      source: "student_submitted",
      status: "pending_verification",
      submittedById: actorId,
    },
  });

  const file = await db.file.create({
    data: {
      mimeType: "image/jpeg",
      originalFilename: `${input.reference}.jpg`,
      sizeBytes: 20n,
      slug: `${input.reference}-proof`,
      storageKey: `${input.reference}-proof`,
      uploadedById: actorId,
    },
  });

  await db.externalPlacementRequest.create({
    data: {
      companyId: company.id,
      companyReviewStatus: "pending",
      positionTitle: "Designer",
      proofOfAcceptanceFileId: file.id,
      slug: input.reference,
      status: "submitted",
      studentId: actorId,
    },
  });

  return company;
};

const registrationRace = async (prefix: string, order: "ab" | "ba") => {
  const { auditor, rep, repTwo } = await fixture(prefix);

  await run(registrationDesk(rep, "Cedar"));
  await run(registrationDesk(repTwo, "Maple"));

  const submit = async (actor: Actor, input: Record<string, string>) =>
    await run(
      saveRegistration(actor, {
        declared: true,
        fields: { ...fields, ...input },
        search: input["companyName"]?.split(" ")[0] ?? "",
      })
    );

  const first = submit(rep, {
    address: "11 Road",
    companyName: "Cedar Works",
    registrationNumber: "SHARED-1",
  });

  const second = submit(repTwo, {
    address: "11 Road",
    companyName: "Maple Studio",
    registrationNumber: "SHARED-1",
  });

  const references = await Promise.all(
    order === "ab" ? [first, second] : [second, first]
  );

  const queue = await run(verificationQueue(auditor, { view: "unassigned" }));

  const keys = references.map((reference) => reference ?? "");

  const rows = keys.map((reference) =>
    queue.rows.find((row) => row.reference === reference)
  );

  const companies = await db.company.findMany({
    where: {
      institutionId: BigInt(auditor.scopeId),
      registeredName: { in: ["Cedar Works", "Maple Studio"] },
    },
    orderBy: { id: "asc" },
  });

  return {
    duplicateCounts: await Promise.all(
      keys.map(
        async (reference) =>
          await db.companyDuplicateReview.count({
            where: { reference },
          })
      )
    ),
    references,
    rows: rows.map((row) => ({
      duplicates: row?.duplicates ?? [],
      reference: row?.reference,
    })),
    statuses: companies.map((row) => row.status),
  };
};

const proposalRace = async (prefix: string, order: "ab" | "ba") => {
  const { auditor, institution, student, studentTwo } = await fixture(prefix);

  const referenceA = `${prefix}-a`;
  const referenceB = `${prefix}-b`;

  const companyA = await setupProposal({
    actor: student,
    companyOverrides: {
      address: "11 Road",
      companyName: "Cedar Works",
      registrationNumber: "SHARED-2",
    },
    institutionId: institution.id,
    reference: referenceA,
  });

  const companyB = await setupProposal({
    actor: studentTwo,
    companyOverrides: {
      address: "11 Road",
      companyName: "Maple Studio",
      registrationNumber: "SHARED-2",
    },
    institutionId: institution.id,
    reference: referenceB,
  });

  const first = run(
    enqueueProposal(student, referenceA, companyA.id, image(1))
  );

  const second = run(
    enqueueProposal(studentTwo, referenceB, companyB.id, image(1))
  );

  const outcomes = await Promise.all(
    order === "ab" ? [first, second] : [second, first]
  );

  const queue = await run(verificationQueue(auditor, { view: "unassigned" }));

  const references = [referenceA, referenceB];

  return {
    duplicateCounts: await Promise.all(
      references.map(
        async (reference) =>
          await db.companyDuplicateReview.count({
            where: { reference },
          })
      )
    ),
    outcomes,
    rows: references.map((reference) => {
      const row = queue.rows.find((item) => item.reference === reference);

      return {
        duplicates: row?.duplicates ?? [],
        reference,
      };
    }),
  };
};

describe("registration workflow", () => {
  afterAll(async () => {
    await runtime.dispose();
    await db.$disconnect();
  });

  it("commits decision audits, old and new history values and outbox notices", async () => {
    const { auditor, rep } = await fixture("registration-workflow-audit");
    const { reference } = await submitRegistration(rep);

    await run(updateVerification(auditor, { reference, action: "claim" }));

    await run(
      decideRegistration(auditor, {
        confirmed: true,
        feedback: { authority: "Replace the letter" },
        reference,
        revision: 1,
        action: "revision",
      })
    );

    const company = await db.company.findFirstOrThrow({
      where: { registeredName: fields.companyName },
    });

    const revisionEvent = await db.verificationEvent.findFirstOrThrow({
      orderBy: { id: "desc" },
      where: { action: "revision", reference },
    });

    const revisionAudit = await db.auditLog.findFirstOrThrow({
      where: {
        action: "verification.registration.revision",
        entityId: company.id,
      },
    });

    const revisionNotice = await db.notification.findFirstOrThrow({
      where: {
        recipientId: BigInt(rep.userId),
        subjectSlug: reference,
        title: "Company registration: revision",
      },
    });

    const revisionRow = await db.verificationRequest.findUniqueOrThrow({
      where: { reference },
    });

    const revisionStatus = revisionRow.status;

    expect(revisionNotice.body).toContain(
      "Authority evidence: Replace the letter"
    );

    const revisionJob = await db.job.findFirstOrThrow({
      where: {
        idempotencyKey: `notification:${revisionNotice.slug}`,
      },
    });

    const resubmitted = await run(
      saveRegistration(rep, {
        declared: true,
        fields: { authority: image(2) },
        reference,
        revision: 1,
      })
    );

    const resubmitEvent = await db.verificationEvent.findFirstOrThrow({
      orderBy: { id: "desc" },
      where: { action: "resubmit", reference },
    });

    const resubmitAudit = await db.auditLog.findFirstOrThrow({
      where: {
        action: "verification.registration.resubmit",
        entityId: company.id,
      },
    });

    const resubmitNotice = await db.notification.findFirstOrThrow({
      where: {
        recipientId: BigInt(auditor.userId),
        subjectSlug: reference,
        title: "Verification request: resubmit",
      },
    });

    const resubmitJob = await db.job.findFirstOrThrow({
      where: {
        idempotencyKey: `notification:${resubmitNotice.slug}`,
      },
    });

    const approved = await run(
      decideRegistration(auditor, {
        action: "approve",
        confirmed: true,
        feedback: {},
        reference,
        revision: 2,
      })
    );

    const approveAudit = await db.auditLog.findFirstOrThrow({
      where: {
        action: "verification.registration.approve",
        entityId: company.id,
      },
    });

    const approveEvent = await db.verificationEvent.findFirstOrThrow({
      orderBy: { id: "desc" },
      where: { action: "approve", reference },
    });

    const approveNotice = await db.notification.findFirstOrThrow({
      where: {
        recipientId: BigInt(rep.userId),
        subjectSlug: reference,
        title: "Company registration: approved",
      },
    });

    const approveJob = await db.job.findFirstOrThrow({
      where: {
        idempotencyKey: `notification:${approveNotice.slug}`,
      },
    });

    expect({
      approveAudit: {
        actorId:
          approveAudit.actorId === null ? null : String(approveAudit.actorId),
        actorRole: approveAudit.actorRole,
        entityType: approveAudit.entityType,
        newValues: approveAudit.newValues,
        previousValues: approveAudit.previousValues,
      },
      approveEvent: {
        newValues: approveEvent.newValues,
        ownerId:
          approveEvent.ownerId === null ? null : String(approveEvent.ownerId),
        previousValues: approveEvent.previousValues,
      },
      approveJobStatus: approveJob.status,
      approveJobType: approveJob.jobType,
      approved,
      resubmit: {
        auditPrevious: resubmitAudit.previousValues,
        eventNew: resubmitEvent.newValues,
        eventPrevious: resubmitEvent.previousValues,
        jobStatus: resubmitJob.status,
        noticeBody: resubmitNotice.body,
        noticeRecipient: String(resubmitNotice.recipientId),
        reference: resubmitted,
      },
      revision: {
        auditNew: revisionAudit.newValues,
        auditPrevious: revisionAudit.previousValues,
        auditActor:
          revisionAudit.actorId === null ? null : String(revisionAudit.actorId),
        eventNew: revisionEvent.newValues,
        eventPrevious: revisionEvent.previousValues,
        jobStatus: revisionJob.status,
        jobType: revisionJob.jobType,
        noticeBody: revisionNotice.body,
        noticeType: revisionNotice.notificationType,
        requestStatus: revisionStatus,
      },
    }).toMatchObject({
      approveAudit: {
        actorId: auditor.userId,
        actorRole: "auditor",
        entityType: "company",
        newValues: {
          decision: "approve",
          outcome: "done",
          reference,
          status: "approved",
        },
        previousValues: { ownerId: auditor.userId, status: "resubmitted" },
      },
      approveEvent: {
        newValues: { ownerId: auditor.userId, status: "approved" },
        ownerId: auditor.userId,
        previousValues: { ownerId: auditor.userId, status: "resubmitted" },
      },
      approveJobStatus: "pending",
      approveJobType: "email_notification",
      approved: true,
      resubmit: {
        auditPrevious: { ownerId: auditor.userId, status: "revision" },
        eventNew: {
          ownerId: auditor.userId,
          status: "resubmitted",
        },
        eventPrevious: { ownerId: auditor.userId, status: "revision" },
        jobStatus: "pending",
        noticeBody: reference,
        noticeRecipient: auditor.userId,
        reference,
      },
      revision: {
        auditNew: {
          decision: "revision",
          outcome: "done",
          reference,
          status: "revision",
        },
        auditPrevious: { ownerId: auditor.userId, status: "reviewing" },
        auditActor: auditor.userId,
        eventNew: { ownerId: auditor.userId, status: "revision" },
        eventPrevious: { ownerId: auditor.userId, status: "reviewing" },
        jobStatus: "pending",
        jobType: "email_notification",
        noticeType: "company_verification",
        requestStatus: "revision",
      },
    });
  });

  it("notifies the original Auditor on proposal resubmission and attaches evidence obligations on approval", async () => {
    const { auditor, institution, student } =
      await fixture("proposal-workflow");

    const reference = "proposal-workflow-host";

    const company = await setupProposal({
      actor: student,
      companyOverrides: {
        address: "11 Road, Manila, Metro Manila",
      },
      institutionId: institution.id,
      reference,
    });

    const rule = await db.evidenceRule.create({
      data: {
        actorId: BigInt(auditor.userId),
        alternatives: "",
        applicability: "new_application",
        correctionInstructions: "Upload a clear current copy.",
        formats: "JPEG",
        instructions: "Upload the current document.",
        institutionId: institution.id,
        justification: "Policy review",
        maxKb: 1024,
        name: "Mayor permit",
        organizationTypes: "*",
        required: true,
        trackExpiry: true,
        version: 1,
      },
    });

    const queued = await run(
      enqueueProposal(student, reference, company.id, image(1))
    );

    const request = await db.verificationRequest.findUniqueOrThrow({
      where: { reference },
    });

    await run(updateVerification(auditor, { reference, action: "claim" }));

    const returned = await run(
      decideRegistration(auditor, {
        action: "revision",
        confirmed: true,
        feedback: { business: "Replace image" },
        notes: "Image unclear",
        reference,
        revision: 1,
      })
    );

    await db.externalPlacementRequest.update({
      where: { slug: reference },
      data: { companyReviewStatus: "pending", status: "submitted" },
    });
    await db.company.update({
      where: { id: company.id },
      data: { status: "pending_verification" },
    });

    const resubmitted = await run(
      enqueueProposal(student, reference, company.id, image(2))
    );

    const resubmitNotice = await db.notification.findFirstOrThrow({
      where: {
        recipientId: BigInt(auditor.userId),
        subjectSlug: reference,
        title: "Verification request: resubmit",
      },
    });

    const resubmitAudit = await db.auditLog.findFirstOrThrow({
      where: {
        action: "verification.proposal.resubmit",
        entityId: company.id,
      },
    });

    const approved = await run(
      decideRegistration(auditor, {
        action: "approve",
        confirmed: true,
        evidence: image(2),
        feedback: {},
        notes: "Checked registry",
        reference,
        revision: 2,
        source: "https://registry.gov.ph/123",
      })
    );

    const obligations = await db.evidenceObligation.findMany({
      where: { companyId: company.id },
    });

    const approveNotice = await db.notification.findFirstOrThrow({
      orderBy: { id: "desc" },
      where: {
        recipientId: BigInt(student.userId),
        subjectSlug: reference,
        title: `External host: ${company.registeredName}`,
      },
    });

    const approveJob = await db.job.findFirstOrThrow({
      where: { idempotencyKey: `notification:${approveNotice.slug}` },
    });

    const storedCompany = await db.company.findUniqueOrThrow({
      where: { id: company.id },
    });

    expect({
      approved,
      approveJobType: approveJob.jobType,
      approveNoticeType: approveNotice.notificationType,
      auditPrevious: resubmitAudit.previousValues,
      obligationNames: obligations.map((row) => row.name),
      obligationRuleIds: obligations.map((row) => String(row.ruleId)),
      queued,
      requestFields: {
        city: request.city,
        industry: request.industry,
        organizationType: request.organizationType,
        province: request.province,
      },
      resubmitNoticeRecipient: String(resubmitNotice.recipientId),
      resubmitted,
      returned,
      ruleId: String(rule.id),
      companyStatus: storedCompany.status,
    }).toStrictEqual({
      approved: true,
      approveJobType: "email_notification",
      approveNoticeType: "external_placement",
      auditPrevious: { ownerId: auditor.userId, status: "revision" },
      obligationNames: ["Mayor permit"],
      obligationRuleIds: [String(rule.id)],
      queued: true,
      requestFields: {
        city: "Metro Manila",
        industry: "Design",
        organizationType: "Not provided",
        province: "Manila",
      },
      resubmitNoticeRecipient: auditor.userId,
      resubmitted: true,
      returned: true,
      ruleId: String(rule.id),
      companyStatus: "verified",
    });
  });

  it("blocks proposal retries after a suspected fraud rejection but not an ordinary rejection", async () => {
    const { auditor, institution, student, studentTwo } =
      await fixture("proposal-rejection");

    const blockedReference = "proposal-rejection-fraud";

    const blockedCompany = await setupProposal({
      actor: student,
      institutionId: institution.id,
      reference: blockedReference,
    });

    await run(
      enqueueProposal(student, blockedReference, blockedCompany.id, image(1))
    );
    await run(
      updateVerification(auditor, {
        reference: blockedReference,
        action: "claim",
      })
    );

    const missingExplanation = await run(
      decideRegistration(auditor, {
        action: "reject",
        category: "Suspected fraud",
        confirmed: true,
        feedback: {},
        reference: blockedReference,
        revision: 1,
      })
    );

    const rejected = await run(
      decideRegistration(auditor, {
        action: "reject",
        category: "Suspected fraud",
        confirmed: true,
        feedback: {},
        reference: blockedReference,
        revision: 1,
        summary: "Forged acceptance letter",
      })
    );

    const secondReference = "proposal-rejection-second";

    const secondCompany = await setupProposal({
      actor: student,
      institutionId: institution.id,
      reference: secondReference,
    });

    const retryBlocked = await run(
      enqueueProposal(student, secondReference, secondCompany.id, image(1))
    );

    const blockedDesk = await db.registrationDesk.findUnique({
      where: { applicantId: BigInt(student.userId) },
    });

    const ordinaryReference = "proposal-rejection-ordinary";

    const ordinaryCompany = await setupProposal({
      actor: studentTwo,
      institutionId: institution.id,
      reference: ordinaryReference,
    });

    await run(
      enqueueProposal(
        studentTwo,
        ordinaryReference,
        ordinaryCompany.id,
        image(1)
      )
    );
    await run(
      updateVerification(auditor, {
        reference: ordinaryReference,
        action: "claim",
      })
    );

    const ordinaryRejected = await run(
      decideRegistration(auditor, {
        action: "reject",
        category: "Unverifiable business",
        confirmed: true,
        feedback: {},
        reference: ordinaryReference,
        revision: 1,
        summary: "No matching registry record",
      })
    );

    const ordinaryDesk = await db.registrationDesk.findUnique({
      where: { applicantId: BigInt(studentTwo.userId) },
    });

    const rejectAudit = await db.auditLog.findFirstOrThrow({
      where: {
        action: "verification.registration.reject",
        entityId: blockedCompany.id,
      },
    });

    const rejectNotice = await db.notification.findFirstOrThrow({
      where: {
        recipientId: BigInt(student.userId),
        subjectSlug: blockedReference,
      },
    });

    expect({
      blockedDesk: blockedDesk?.blocked ?? false,
      missingExplanation,
      ordinaryDesk: ordinaryDesk?.blocked ?? false,
      ordinaryRejected,
      rejectAudit: {
        newValues: rejectAudit.newValues,
        previousValues: rejectAudit.previousValues,
        reason: rejectAudit.reason,
      },
      rejectNoticeType: rejectNotice.notificationType,
      rejected,
      retryBlocked,
    }).toStrictEqual({
      blockedDesk: true,
      missingExplanation: false,
      ordinaryDesk: false,
      ordinaryRejected: true,
      rejectAudit: {
        newValues: {
          category: "Suspected fraud",
          decision: "reject",
          outcome: "done",
          ownerId: auditor.userId,
          reference: blockedReference,
          status: "rejected",
          summary: "Forged acceptance letter",
        },
        previousValues: { ownerId: auditor.userId, status: "reviewing" },
        reason: "Suspected fraud: Forged acceptance letter",
      },
      rejectNoticeType: "external_placement",
      rejected: true,
      retryBlocked: false,
    });
  });

  it("keeps private draft companies out of the Auditor directory and marks submitted registrations pending verification", async () => {
    const { auditor, rep } = await fixture("registration-draft");

    const draft = await db.company.create({
      data: {
        address: fields.address,
        contactEmail: fields.contactEmail,
        contactPhone: fields.contactPhone,
        employerUserId: BigInt(rep.userId),
        industry: fields.industry,
        institutionId: BigInt(rep.scopeId),
        registeredName: fields.companyName,
        slug: "registration-draft-private",
        source: "employer_registered",
        status: "draft",
      },
    });

    const beforeDirectory = await run(
      listCompanyDirectory({ actor: auditor, search: "Cedar" })
    );

    const { reference } = await submitRegistration(rep);

    const submittedCompany = await db.company.findUniqueOrThrow({
      where: { id: draft.id },
    });

    const afterDirectory = await run(
      listCompanyDirectory({ actor: auditor, search: "Cedar" })
    );

    const pendingDirectory = await run(
      listCompanyDirectory({
        actor: auditor,
        search: "Cedar",
        status: "pending_verification",
      })
    );

    const draftDetail = await db.company.findUniqueOrThrow({
      where: { id: draft.id },
    });

    expect({
      afterDirectory: afterDirectory.map((row) => ({
        id: row.id,
        status: row.status,
      })),
      beforeDirectory: beforeDirectory.map((row) => row.id),
      draftStatus: draftDetail.status,
      pendingDirectory: pendingDirectory.map((row) => row.id),
      reference,
      submittedCompanyId: submittedCompany.slug,
      submittedStatus: submittedCompany.status,
    }).toStrictEqual({
      afterDirectory: [
        { id: submittedCompany.slug, status: "pending_verification" },
      ],
      beforeDirectory: [],
      draftStatus: "pending_verification",
      pendingDirectory: [submittedCompany.slug],
      reference,
      submittedCompanyId: submittedCompany.slug,
      submittedStatus: "pending_verification",
    });
  });

  it("serializes concurrent duplicate registrations and proposals in both orderings", async () => {
    const ab = await registrationRace("race-registration-ab", "ab");
    const ba = await registrationRace("race-registration-ba", "ba");

    for (const result of [ab, ba]) {
      expect(result.references.every(Boolean)).toBeTruthy();
      expect(result.duplicateCounts.every((count) => count > 0)).toBeTruthy();
      expect(result.statuses).toStrictEqual([
        "pending_verification",
        "pending_verification",
      ]);
      expect(
        result.rows.every((row) => (row.duplicates?.length ?? 0) > 0)
      ).toBeTruthy();
    }

    const proposalAb = await proposalRace("race-proposal-ab", "ab");
    const proposalBa = await proposalRace("race-proposal-ba", "ba");

    for (const result of [proposalAb, proposalBa]) {
      expect(result.outcomes).toStrictEqual([true, true]);
      expect(result.duplicateCounts.every((count) => count > 0)).toBeTruthy();
      expect(
        result.rows.every((row) => (row.duplicates?.length ?? 0) > 0)
      ).toBeTruthy();
    }
  });

  it("resolves a registration duplicate without auto-linking companies", async () => {
    const { auditor, rep, repTwo } = await fixture("registration-resolve");
    await run(registrationDesk(rep, "Cedar"));
    await run(registrationDesk(repTwo, "Maple"));

    const first = await run(
      saveRegistration(rep, {
        declared: true,
        fields,
        search: "Cedar",
      })
    );

    const second = await run(
      saveRegistration(repTwo, {
        declared: true,
        fields: {
          ...fields,
          address: "11 Road",
          companyName: "Maple Studio",
          registrationNumber: "CW123",
        },
        search: "Maple",
      })
    );

    if (first === null || second === null) {
      throw new Error("Registrations were not saved");
    }

    await run(
      updateVerification(auditor, { reference: second, action: "claim" })
    );
    const review = await run(registrationReview(auditor, second));

    const resolved = await run(
      resolveDuplicate(auditor, {
        candidateCompanyId: String(
          await db.company
            .findFirstOrThrow({
              where: {
                institutionId: BigInt(auditor.scopeId),
                registeredName: "Cedar Works",
              },
            })
            .then((row) => row.id)
        ),
        reason: "Same registration number",
        reference: second,
        status: "confirmed",
      })
    );

    const resolvedCompany = await db.company.findFirstOrThrow({
      where: { registeredName: "Maple Studio" },
    });

    expect({
      candidateNames: review?.duplicates.candidates.map((row) => row.name),
      mergedInto: resolvedCompany.mergedIntoId,
      resolved,
      status: resolvedCompany.status,
    }).toStrictEqual({
      candidateNames: ["Cedar Works"],
      mergedInto: null,
      resolved: true,
      status: "pending_verification",
    });
  });
});
