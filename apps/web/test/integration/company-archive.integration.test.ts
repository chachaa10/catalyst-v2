import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";

import { FileStorage } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  publishPosting,
  listVerifiedCompanies,
} from "@catalyst-v2/core/internships";
import { createAppLayer } from "@catalyst-v2/core/layers";
import {
  exportCompanyReport,
  previewCompanyReport,
  archiveCompany,
  deleteCompany,
  findMatchingCompany,
  getCompanyLifecycle,
  getRepresentativeCompanyProfile,
  listCompanies,
  listCompanyDirectory,
  restoreCompany,
  updateCompanyProfile,
} from "@catalyst-v2/core/organizations";
import type { ArchiveBlockerCode } from "@catalyst-v2/core/organizations";
import {
  decideEvidence,
  evidenceDesk,
  submitEvidence,
  sweepVerification,
  updateVerification,
} from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import { Array as EffectArray, Effect, Layer, ManagedRuntime } from "effect";
import { afterAll, describe, it } from "vite-plus/test";

import { testDatabaseUrl } from "./env";
import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import { truncateTestDatabase } from "./truncate";

const day = 86_400_000;

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * day);

const placementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
  "completed",
  "cancelled",
  "terminated",
] as const;

const actorOf = (
  user: { id: bigint; slug: string },
  role: Actor["role"],
  scopeId: string,
  scopeType: Actor["scopeType"]
) =>
  ({
    assignmentId: user.slug,
    role,
    scopeId,
    scopeType,
    userId: String(user.id),
  }) satisfies Actor;

const seedWorld = async (db: Database, slug: string) => {
  const { actor: adminActor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const now = new Date();

  const makeUser = async (
    userSlug: string,
    role: "auditor" | "company_representative" | "student"
  ) =>
    await db.user.create({
      data: {
        email: `${userSlug}@archive.test`,
        givenName: "Test",
        institutionId: institution,
        name: userSlug,
        role,
        slug: userSlug,
        status: "active",
        surname: "User",
      },
    });

  const auditor = await makeUser(`${slug}-auditor`, "auditor");
  const rep = await makeUser(`${slug}-rep`, "company_representative");
  const student = await makeUser(`${slug}-student`, "student");

  await db.studentProfile.create({
    data: { studentId: "20269901", userId: student.id },
  });

  const term = await db.academicTerm.create({
    data: {
      academicYear: "2026-2027",
      code: `${slug}-term`,
      endDate: addDays(now, 180),
      institutionId: institution,
      name: `${slug} term`,
      semester: "first",
      slug: `${slug}-term`,
      startDate: addDays(now, -30),
      status: "active",
    },
  });

  const program = await db.program.create({
    data: {
      abbreviation: "BSIT",
      institutionId: institution,
      name: "BS Information Technology",
      ojtStartYear: 3,
      requiredHoursDefault: 300,
      slug: `${slug}-program`,
      totalYearLevels: 4,
    },
  });

  const section = await db.section.create({
    data: {
      generatedName: "BSIT 3-A",
      programId: program.id,
      sectionIdentifier: "A",
      slug: `${slug}-section`,
      termId: term.id,
      yearLevel: 3,
    },
  });

  await db.enrollment.create({
    data: {
      programId: program.id,
      sectionId: section.id,
      slug: `${slug}-enrollment`,
      studentId: student.id,
      termId: term.id,
      yearLevel: 3,
    },
  });

  const company = await db.company.create({
    data: {
      address: "Manila",
      contactEmail: rep.email,
      contactPhone: "12345",
      employerUserId: rep.id,
      industry: "Technology",
      institutionId: institution,
      registeredName: `${slug} Company`,
      slug: `${slug}-company`,
      source: "employer_registered",
      status: "verified",
      verifiedAt: addDays(now, -5),
      verifiedById: auditor.id,
    },
  });

  await db.companyRepresentative.create({
    data: {
      companyId: company.id,
      email: rep.email,
      fullName: rep.name,
      isAuthorizedRepresentative: true,
      jobTitle: "Director",
      slug: `${slug}-rep-member`,
      status: "active",
      userId: rep.id,
    },
  });

  return {
    adminActor,
    auditor,
    auditorActor: actorOf(auditor, "auditor", institutionId, "institution"),
    company,
    institution,
    now,
    program,
    rep,
    repActor: actorOf(rep, "company_representative", company.slug, "company"),
    student,
    studentActor: actorOf(student, "student", institutionId, "institution"),
  };
};

const createPosting = async (
  db: Database,
  input: {
    companyId: bigint;
    createdById: bigint;
    slug: string;
    status: "draft" | "published" | "closed";
    takedownStatus?: string | null;
    when?: Date;
  }
) => {
  const now = input.when ?? new Date();

  return await db.posting.create({
    data: {
      availableSlots: 2,
      closedAt: input.status === "closed" ? now : null,
      companyId: input.companyId,
      createdAt: now,
      createdById: input.createdById,
      deadline: addDays(now, 10),
      description: "A long enough posting description for testing.",
      expectedStartDate: addDays(now, 20),
      location: "Manila",
      positionTitle: "Developer Intern",
      publishedAt: input.status === "published" ? now : null,
      slug: input.slug,
      status: input.status,
      takedownStatus: input.takedownStatus ?? null,
      updatedAt: now,
      workArrangement: "onsite",
    },
  });
};

const createRule = async (
  db: Database,
  input: {
    applicability?: string;
    auditorId: bigint;
    institutionId: bigint;
    name: string;
    version?: number;
  }
) =>
  await db.evidenceRule.create({
    data: {
      actorId: input.auditorId,
      alternatives: "",
      applicability: input.applicability ?? "all",
      correctionInstructions: "Upload a clear current copy.",
      formats: "JPEG,PNG",
      instructions: "Upload the current document.",
      institutionId: input.institutionId,
      justification: "Policy review",
      maxKb: 1024,
      name: input.name,
      organizationTypes: "*",
      required: true,
      trackExpiry: true,
      version: input.version ?? 1,
    },
  });

const createPlacement = async (
  db: Database,
  input: {
    companyId: bigint;
    programId: bigint;
    slug: string;
    source: "internal" | "external";
    status: (typeof placementStatuses)[number];
    studentId: bigint;
  }
) =>
  await db.placement.create({
    data: {
      companyId: input.companyId,
      confirmedAt: new Date(),
      positionTitle: "Developer Intern",
      programId: input.programId,
      requiredHoursSnapshot: 300,
      slug: input.slug,
      source: input.source,
      status: input.status,
      studentId: input.studentId,
    },
  });

const createVerificationRequest = async (
  db: Database,
  input: {
    applicantId: bigint;
    companyId: bigint;
    companyName: string;
    institutionId: bigint;
    kind: "registration" | "replacement" | "change" | "renewal";
    reference: string;
  }
) => {
  await db.verificationRequest.create({
    data: {
      applicantId: input.applicantId,
      city: "Manila",
      companyName: input.companyName,
      duplicates: [],
      industry: "Technology",
      institutionId: input.institutionId,
      kind: input.kind,
      missing: [],
      organizationType: "Corporation",
      province: "Metro Manila",
      reference: input.reference,
      status: "submitted",
    },
  });
  await db.registrationVersion.create({
    data: {
      companyId: input.companyId,
      payload: JSON.stringify({}),
      reference: input.reference,
      revision: 1,
    },
  });
};

describe("company archive and restoration", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("rejects protected company report fields and audits only allowed downloads", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "reports");

      const input = {
        actor: world.auditorActor,
        view: "registry",
        search: "reports",
      };

      const notes = await run(
        outcomeOf(exportCompanyReport({ ...input, columns: "internalNotes" }))
      );

      const attachments = await run(
        outcomeOf(
          exportCompanyReport({ ...input, columns: "verificationAttachments" })
        )
      );

      assert.deepEqual(
        [notes.code, attachments.code],
        ["FORBIDDEN", "FORBIDDEN"]
      );

      const denied = await run(
        outcomeOf(exportCompanyReport({ ...input, actor: world.studentActor }))
      );

      assert.equal(denied.code, "FORBIDDEN");

      const stale = await run(
        outcomeOf(
          exportCompanyReport({
            ...input,
            actor: { ...input.actor, scopeId: "different-school" },
          })
        )
      );

      assert.equal(stale.code, "FORBIDDEN");
      assert.equal(
        await db.auditLog.count({ where: { action: "report_export.read" } }),
        0
      );
    });
  });

  it.each([
    "registry",
    "verification",
    "participation",
    "postings",
    "recruitment",
    "compliance",
    "moa",
  ])(
    "reconciles filtered %s preview pages with the audited CSV",
    async (view) => {
      await withTestDatabase(async ({ db, run }) => {
        const world = await seedWorld(db, "reports");
        const companyId = world.company.id;

        const posting = await createPosting(db, {
          companyId,
          createdById: world.rep.id,
          slug: "sample-post",
          status: "published",
        });

        await db.application.create({
          data: {
            studentId: world.student.id,
            postingId: posting.id,
            status: "submitted",
            slug: "sample-application",
            coverNote: "Private note",
          },
        });
        await db.companyVerificationReview.create({
          data: {
            companyId,
            reviewerId: world.auditor.id,
            slug: "sample-review",
            decision: "approved",
            reason: "Private note",
            newStatus: "verified",
          },
        });
        await db.moaSharedAgreement.create({
          data: {
            companyId,
            slug: "sample-agreement",
            notarized: true,
            isActive: true,
            notes: "Private note",
            coveredFrom: addDays(world.now, -1),
            coveredUntil: addDays(world.now, 3),
          },
        });

        const attachment = await db.file.create({
          data: {
            mimeType: "image/jpeg",
            originalFilename: "attachment.jpg",
            scanStatus: "clean",
            sizeBytes: 10,
            slug: "attachment",
            storageKey: "private/attachment",
            uploadedById: world.rep.id,
            visibility: "private",
          },
        });

        await db.companyDocument.create({
          data: {
            companyId,
            documentType: "business_permit",
            fileId: attachment.id,
            slug: "sample-document",
            status: "accepted",
            reviewFeedback: "Private note",
          },
        });
        await db.company.createMany({
          data: EffectArray.range(0, 11).map((index) => ({
            registeredName: index === 11 ? "Other" : `Reports ${index}`,
            slug: `extra-${index}`,
            institutionId: world.institution,
            industry: "Technology",
            address: "Manila",
            contactEmail: "hidden@example.test",
            contactPhone: "12345",
            statusReason: "Internal notes",
            source: "employer_registered" as const,
            status: "verified" as const,
          })),
        });
        const input = { actor: world.auditorActor, view, search: "reports" };
        const first = await run(previewCompanyReport({ ...input, page: 1 }));
        const last = await run(previewCompanyReport({ ...input, page: 2 }));
        const file = await run(exportCompanyReport({ ...input, page: 2 }));
        const csv = new TextDecoder().decode(file.bytes);

        const represented = await run(
          previewCompanyReport({
            ...input,
            actor: { ...input.actor, scopeId: "main" },
            presence: "with",
          })
        );

        const metrics = new Map([
          ["registry", ["Technology", "Manila", "employer registered"]],
          ["participation", ["1", "With representative"]],
          ["recruitment", ["1", "0"]],
        ]);

        assert.deepEqual(represented.rows, [
          ["reports Company", "verified", ...(metrics.get(view) ?? ["1", "1"])],
        ]);
        assert.equal(first.total, 12);
        assert.equal(last.rows.length, 2);
        assert.deepEqual(
          csv.split("\r\n"),
          [first.columns, ...first.rows, ...last.rows].map((row) =>
            row.map((value) => `"${value}"`).join(",")
          )
        );
        assert.doesNotMatch(
          csv,
          /hidden@|Internal notes|Other|attachment|Private note|student-reports/iu
        );
        assert.equal(
          await db.auditLog.count({
            where: { actorId: world.auditor.id, action: "report_export.read" },
          }),
          1
        );
      });
    }
  );

  it("lists the five company states with last recruitment activity", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "directory");
      const activity = addDays(world.now, -3);
      await createPosting(db, {
        companyId: world.company.id,
        createdById: world.rep.id,
        slug: "directory-posting",
        status: "published",
        when: activity,
      });
      await db.company.createMany({
        data: [
          {
            address: "Manila",
            contactEmail: "pending@archive.test",
            contactPhone: "1",
            industry: "Retail",
            institutionId: world.institution,
            registeredName: "Pending Company",
            slug: "directory-pending",
            source: "employer_registered",
            status: "pending_verification",
          },
          {
            address: "Manila",
            contactEmail: "rev@archive.test",
            contactPhone: "1",
            industry: "Retail",
            institutionId: world.institution,
            registeredName: "Revision Company",
            slug: "directory-revision",
            source: "employer_registered",
            status: "needs_revision",
          },
          {
            address: "Manila",
            contactEmail: "rejected@archive.test",
            contactPhone: "1",
            industry: "Retail",
            institutionId: world.institution,
            registeredName: "Rejected Company",
            slug: "directory-rejected",
            source: "employer_registered",
            status: "rejected",
          },
          {
            address: "Manila",
            contactEmail: "archived@archive.test",
            contactPhone: "1",
            industry: "Retail",
            institutionId: world.institution,
            registeredName: "Archived Company",
            slug: "directory-archived",
            source: "employer_registered",
            status: "verified",
          },
        ],
      });

      const archived = await run(
        archiveCompany({
          actor: world.auditorActor,
          companyId: "directory-archived",
          reason: "Company closed operations",
        })
      );

      assert.equal(archived.status, "archived");

      const rows = await run(
        listCompanyDirectory({ actor: world.auditorActor, search: "" })
      );

      const states = new Map(rows.map((row) => [row.name, row]));
      assert.equal(
        states.get(world.company.registeredName)?.status,
        "verified"
      );
      assert.equal(
        states.get("Pending Company")?.status,
        "pending_verification"
      );
      assert.equal(states.get("Revision Company")?.status, "needs_revision");
      assert.equal(states.get("Rejected Company")?.status, "rejected");
      assert.equal(states.get("Archived Company")?.status, "archived");
      assert.equal(
        states.get(world.company.registeredName)?.lastRecruitmentActivityAt,
        activity.toISOString()
      );

      const filtered = await run(
        listCompanyDirectory({
          actor: world.auditorActor,
          search: "",
          status: "archived",
        })
      );

      assert.ok(filtered.some((row) => row.name === "Archived Company"));
      assert.ok(filtered.every((row) => row.status === "archived"));
    });
  });

  it("requires a reason and refuses each blocking commitment", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "blockers");
      const actor = world.auditorActor;

      const missingReason = await run(
        Effect.result(
          archiveCompany({
            actor,
            companyId: world.company.slug,
            reason: "   ",
          })
        )
      );

      assert.equal(missingReason._tag, "Failure");

      const posting = await createPosting(db, {
        companyId: world.company.id,
        createdById: world.rep.id,
        slug: "blocker-posting",
        status: "published",
      });

      const archiveFailure = async (reason: string) => {
        const result = await run(
          Effect.result(
            archiveCompany({ actor, companyId: world.company.slug, reason })
          )
        );

        return result._tag === "Failure";
      };

      const hasBlocker = async (code: ArchiveBlockerCode) => {
        const detail = await run(
          getCompanyLifecycle({ actor, companyId: world.company.slug })
        );

        return detail.blockers.includes(code);
      };

      assert.ok(await archiveFailure("Testing active posting"));
      assert.ok(await hasBlocker("active_posting"));
      await db.posting.update({
        data: { closedAt: new Date(), status: "closed" },
        where: { id: posting.id },
      });

      const application = await db.application.create({
        data: {
          appliedAt: new Date(),
          postingId: posting.id,
          slug: "blocker-application",
          status: "submitted",
          studentId: world.student.id,
        },
      });

      assert.ok(await archiveFailure("Testing unresolved application"));
      assert.ok(await hasBlocker("unresolved_application"));

      await db.application.update({
        data: { decidedAt: new Date(), status: "rejected" },
        where: { id: application.id },
      });
      await db.offer.create({
        data: {
          applicationId: application.id,
          expiresAt: addDays(new Date(), 5),
          offeredById: world.rep.id,
          slug: "blocker-offer",
          status: "pending",
        },
      });
      assert.ok(await archiveFailure("Testing unresolved offer"));
      assert.ok(await hasBlocker("unresolved_offer"));
      await db.offer.updateMany({
        data: { respondedAt: new Date(), status: "declined" },
        where: { slug: "blocker-offer" },
      });

      const internalPlacement = await createPlacement(db, {
        companyId: world.company.id,
        programId: world.program.id,
        slug: "blocker-internal",
        source: "internal",
        status: "active",
        studentId: world.student.id,
      });

      assert.ok(await archiveFailure("Testing internal placement"));
      assert.ok(await hasBlocker("ongoing_internal_placement"));
      await db.placement.update({
        data: { status: "completed" },
        where: { id: internalPlacement.id },
      });

      const externalPlacement = await createPlacement(db, {
        companyId: world.company.id,
        programId: world.program.id,
        slug: "blocker-external",
        source: "external",
        status: "pending_deployment",
        studentId: world.student.id,
      });

      assert.ok(await archiveFailure("Testing external placement"));
      assert.ok(await hasBlocker("ongoing_external_placement"));
      await db.placement.update({
        data: { status: "completed" },
        where: { id: externalPlacement.id },
      });

      await createVerificationRequest(db, {
        applicantId: world.rep.id,
        companyId: world.company.id,
        companyName: world.company.registeredName,
        institutionId: world.institution,
        kind: "registration",
        reference: "blocker-verification",
      });
      assert.ok(await archiveFailure("Testing pending verification"));
      assert.ok(await hasBlocker("pending_verification_request"));
      await db.verificationRequest.update({
        data: { completedAt: new Date(), status: "approved" },
        where: { reference: "blocker-verification" },
      });

      await createVerificationRequest(db, {
        applicantId: world.rep.id,
        companyId: world.company.id,
        companyName: world.company.registeredName,
        institutionId: world.institution,
        kind: "replacement",
        reference: "blocker-replacement",
      });
      assert.ok(await archiveFailure("Testing pending replacement"));
      assert.ok(await hasBlocker("pending_replacement_request"));
      await db.verificationRequest.update({
        data: { completedAt: new Date(), status: "approved" },
        where: { reference: "blocker-replacement" },
      });

      const archived = await run(
        archiveCompany({
          actor,
          companyId: world.company.slug,
          reason: "All blockers resolved",
        })
      );

      assert.equal(archived.status, "archived");
    });
  });

  it("hides archived companies from discovery and new registration choices and keeps history", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "hidden");

      const posting = await createPosting(db, {
        companyId: world.company.id,
        createdById: world.rep.id,
        slug: "hidden-posting",
        status: "published",
      });

      await db.posting.update({
        data: { closedAt: new Date(), status: "closed" },
        where: { id: posting.id },
      });

      const file = await db.file.create({
        data: {
          mimeType: "image/jpeg",
          originalFilename: "permit.jpg",
          scanStatus: "clean",
          sizeBytes: 10,
          slug: "hidden-permit-file",
          storageKey: "test/hidden-permit-file",
          uploadedById: world.rep.id,
          visibility: "private",
        },
      });

      await db.companyDocument.create({
        data: {
          companyId: world.company.id,
          documentType: "business_permit",
          fileId: file.id,
          slug: "hidden-document",
        },
      });
      await run(
        archiveCompany({
          actor: world.auditorActor,
          companyId: world.company.slug,
          reason: "Retired host",
        })
      );

      const match = await run(
        findMatchingCompany({
          actor: world.auditorActor,
          address: world.company.address,
          name: world.company.registeredName,
        })
      );

      assert.equal(match, null);

      const discovered = await run(
        listVerifiedCompanies({
          actor: world.studentActor,
          query: { industry: "", location: "", page: 1, q: "hidden" },
        })
      );

      assert.equal(
        discovered.items.some(
          (item) => item.name === world.company.registeredName
        ),
        false
      );

      const detail = await run(
        getCompanyLifecycle({
          actor: world.auditorActor,
          companyId: world.company.slug,
        })
      );

      assert.equal(detail.status, "archived");
      assert.equal(detail.archiveReason, "Retired host");
      assert.ok(detail.history.some((row) => row.action === "company.archive"));
      assert.equal(
        await db.companyDocument.count({
          where: { companyId: world.company.id },
        }),
        1
      );
    });
  });

  it("reuses verified approval only when all applicable evidence is valid", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "reuse");

      const rule = await createRule(db, {
        auditorId: world.auditor.id,
        institutionId: world.institution,
        name: "Business permit",
      });

      await db.evidenceObligation.create({
        data: {
          companyId: world.company.id,
          expiry: addDays(world.now, 60),
          name: rule.name,
          required: true,
          ruleId: rule.id,
        },
      });
      await run(
        archiveCompany({
          actor: world.auditorActor,
          companyId: world.company.slug,
          reason: "Paused operations",
        })
      );

      const restored = await run(
        restoreCompany({
          actor: world.auditorActor,
          companyId: world.company.slug,
          reason: "Operations resume",
        })
      );

      assert.equal(restored.approvalReused, true);
      assert.equal(restored.requestedEvidence.length, 0);
      assert.equal(restored.company.status, "verified");
      assert.equal(
        restored.company.verifiedAt,
        world.company.verifiedAt?.toISOString()
      );
      assert.equal(
        await db.verificationRequest.count({ where: { kind: "renewal" } }),
        0
      );
    });
  });

  it("requests only missing, expired and outdated evidence and keeps restrictions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "gaps");

      const permit = await createRule(db, {
        auditorId: world.auditor.id,
        institutionId: world.institution,
        name: "Business permit",
      });

      const taxOld = await createRule(db, {
        auditorId: world.auditor.id,
        institutionId: world.institution,
        name: "Tax clearance",
        version: 1,
      });

      const taxNew = await createRule(db, {
        auditorId: world.auditor.id,
        institutionId: world.institution,
        name: "Tax clearance",
        version: 2,
      });

      await createRule(db, {
        applicability: "existing_company",
        auditorId: world.auditor.id,
        institutionId: world.institution,
        name: "Insurance",
      });

      const expiringRule = await createRule(db, {
        auditorId: world.auditor.id,
        institutionId: world.institution,
        name: "Business permit expiring",
      });

      await db.evidenceObligation.createMany({
        data: [
          {
            companyId: world.company.id,
            expiry: addDays(world.now, 60),
            name: permit.name,
            required: true,
            ruleId: permit.id,
          },
          {
            companyId: world.company.id,
            expiry: addDays(world.now, 30),
            name: taxOld.name,
            required: true,
            ruleId: taxOld.id,
          },
          {
            companyId: world.company.id,
            expiry: addDays(world.now, -60),
            name: expiringRule.name,
            required: true,
            ruleId: expiringRule.id,
          },
        ],
      });

      const takedownPosting = await createPosting(db, {
        companyId: world.company.id,
        createdById: world.rep.id,
        slug: "gaps-takedown-posting",
        status: "closed",
        takedownStatus: "taken_down",
      });

      await run(
        archiveCompany({
          actor: world.auditorActor,
          companyId: world.company.slug,
          reason: "Paused operations",
        })
      );

      const restored = await run(
        restoreCompany({
          actor: world.auditorActor,
          companyId: world.company.slug,
          reason: "Operations resume",
        })
      );

      assert.equal(restored.approvalReused, false);
      assert.equal(restored.company.status, "needs_revision");
      assert.equal(restored.company.restorationPending, true);
      assert.equal(restored.company.evidenceRestricted, true);
      assert.equal(restored.company.postingTakedowns, 1);
      assert.deepEqual(
        restored.requestedEvidence.map((gap) => ({
          name: gap.name,
          reason: gap.reason,
        })),
        [
          { name: "Business permit expiring", reason: "expired" },
          { name: "Insurance", reason: "missing" },
          { name: "Tax clearance", reason: "outdated" },
        ]
      );

      const permitObligation = await db.evidenceObligation.findFirstOrThrow({
        where: { companyId: world.company.id, name: permit.name },
      });

      assert.equal(
        permitObligation.expiry?.toISOString().slice(0, 10),
        addDays(world.now, 60).toISOString().slice(0, 10)
      );

      const taxObligation = await db.evidenceObligation.findFirstOrThrow({
        where: { companyId: world.company.id, name: taxNew.name },
      });

      assert.equal(taxObligation.ruleId, taxNew.id);
      assert.equal(
        await db.evidenceObligation.count({
          where: { companyId: world.company.id, name: "Insurance" },
        }),
        1
      );

      const notifications = await db.notification.findMany({
        where: { recipientId: world.rep.id },
        select: { title: true },
      });

      assert.equal(notifications.length, 3);
      assert.equal(
        notifications.some((notice) =>
          notice.title.startsWith(
            "Company evidence requested: Business permit version"
          )
        ),
        false
      );

      const postingAfter = await db.posting.findUniqueOrThrow({
        where: { id: takedownPosting.id },
      });

      assert.equal(postingAfter.takedownStatus, "taken_down");
    });
  });

  it("restores verified after requested restoration evidence is approved", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "complete");

      const rule = await createRule(db, {
        auditorId: world.auditor.id,
        institutionId: world.institution,
        name: "Renewed permit",
      });

      await db.evidenceObligation.create({
        data: {
          companyId: world.company.id,
          expiry: addDays(world.now, -60),
          name: rule.name,
          required: true,
          ruleId: rule.id,
        },
      });
      await run(
        archiveCompany({
          actor: world.auditorActor,
          companyId: world.company.slug,
          reason: "Paused operations",
        })
      );

      const restored = await run(
        restoreCompany({
          actor: world.auditorActor,
          companyId: world.company.slug,
          reason: "Operations resume",
        })
      );

      assert.equal(restored.company.status, "needs_revision");
      assert.equal(restored.requestedEvidence.length, 1);

      const desk = await run(evidenceDesk(world.repActor));
      assert.ok(desk);
      const item = desk.items.find((entry) => entry.name === rule.name);
      assert.ok(item);

      const image = readFileSync(
        new URL("../registration-1.jpg", import.meta.url)
      ).toString("base64");

      const submitted = await run(
        submitEvidence(world.repActor, {
          expiry: "2099-12-31",
          id: item.id,
          image,
          version: String(item.version),
        })
      );

      assert.ok(submitted);
      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference: submitted.reference,
        })
      );

      const currentDesk = await run(evidenceDesk(world.repActor));

      const current = currentDesk?.items.find(
        (entry) => entry.name === rule.name
      );

      assert.ok(current);

      const approved = await run(
        decideEvidence(world.auditorActor, {
          action: "approve",
          feedback: "",
          id: item.id,
          submissionRevision: 1,
          version: String(current.version),
        })
      );

      assert.ok(approved);

      const companyAfter = await db.company.findUniqueOrThrow({
        where: { id: world.company.id },
      });

      assert.equal(companyAfter.status, "verified");
      assert.equal(companyAfter.restorationPending, false);
      assert.ok(
        (await db.auditLog.count({
          where: {
            action: "company.restore.complete",
            entitySlug: world.company.slug,
          },
        })) === 1
      );
    });
  });

  it("never changes verification because of inactivity and denies permanent deletion", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "inactive");
      const old = addDays(world.now, -730);
      await db.company.update({
        data: { updatedAt: old, verifiedAt: old },
        where: { id: world.company.id },
      });
      await run(sweepVerification());

      const rows = await run(
        listCompanyDirectory({ actor: world.auditorActor, search: "inactive" })
      );

      assert.equal(
        rows.find((row) => row.id === world.company.slug)?.status,
        "verified"
      );

      const detail = await run(
        getCompanyLifecycle({
          actor: world.auditorActor,
          companyId: world.company.slug,
        })
      );

      assert.equal(detail.status, "verified");

      const companyAfter = await db.company.findUniqueOrThrow({
        where: { id: world.company.id },
      });

      assert.equal(companyAfter.status, "verified");

      const denied = await run(
        outcomeOf(
          deleteCompany({
            actor: world.auditorActor,
            companyId: world.company.slug,
          })
        )
      );

      assert.equal(denied.code, "FORBIDDEN");
      assert.ok(denied.message.includes("archived"));
      assert.notEqual(
        await db.company.findUnique({ where: { id: world.company.id } }),
        null
      );
    });
  });

  it("resolves archival racing a new posting safely", async () => {
    const client = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
    const runtime = ManagedRuntime.make(createAppLayer(client));

    try {
      await truncateTestDatabase(client);
      const world = await seedWorld(client, "race");

      const poster = await createPosting(client, {
        companyId: world.company.id,
        createdById: world.rep.id,
        slug: "race-posting",
        status: "draft",
      });

      const [archiveResult, publishResult] = await Promise.all([
        runtime.runPromise(
          Effect.result(
            archiveCompany({
              actor: world.auditorActor,
              companyId: world.company.slug,
              reason: "Race archive",
            })
          )
        ),
        runtime.runPromise(
          Effect.result(
            publishPosting({
              actor: world.repActor,
              postingId: poster.slug,
            })
          )
        ),
      ]);

      const companyAfter = await client.company.findUniqueOrThrow({
        where: { id: world.company.id },
      });

      const postingAfter = await client.posting.findUniqueOrThrow({
        where: { id: poster.id },
      });

      const archived = companyAfter.archivedAt !== null;
      const activePosting = postingAfter.status === "published";
      assert.equal(archived && activePosting, false);
      assert.equal(
        archiveResult._tag === "Success" || publishResult._tag === "Success",
        true
      );
    } finally {
      await truncateTestDatabase(client);
      await runtime.dispose();
      await client.$disconnect();
    }
  });

  it("lets an active representative edit public profile fields with an audit diff", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "profile");

      const before = await run(
        getRepresentativeCompanyProfile({ actor: world.repActor })
      );

      assert.ok(before);
      assert.equal(before.companyId, world.company.slug);

      const updated = await run(
        updateCompanyProfile({
          actor: world.repActor,
          companyId: world.company.slug,
          profile: {
            contactEmail: "public@profile.test",
            contactPhone: "555-0100",
            description: "Updated public description",
            website: "https://profile.example",
          },
        })
      );

      assert.equal(updated.description, "Updated public description");
      assert.equal(updated.website, "https://profile.example");
      assert.equal(updated.contactEmail, "public@profile.test");

      const audit = await db.auditLog.findFirstOrThrow({
        where: {
          action: "company.profile.update",
          entitySlug: world.company.slug,
        },
      });

      assert.equal(audit.reason, null);
      assert.deepEqual(audit.previousValues, {
        contactEmail: world.rep.email,
        contactPhone: "12345",
        description: null,
        logoFileId: null,
        website: null,
      });

      const invalid = await run(
        outcomeOf(
          updateCompanyProfile({
            actor: world.repActor,
            companyId: world.company.slug,
            profile: { contactEmail: "not-an-email" },
          })
        )
      );

      assert.equal(invalid.code, "VALIDATION");

      const denied = await run(
        outcomeOf(
          updateCompanyProfile({
            actor: world.studentActor,
            companyId: world.company.slug,
            profile: { description: "No access" },
          })
        )
      );

      assert.equal(denied.code, "FORBIDDEN");
    });
  });

  it("denies Admin access to company lifecycle history and directory", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedWorld(db, "admin-lifecycle");

      const lifecycle = await run(
        outcomeOf(
          getCompanyLifecycle({
            actor: world.adminActor,
            companyId: world.company.slug,
          })
        )
      );

      const directory = await run(
        listCompanyDirectory({ actor: world.adminActor, search: "" })
      );

      assert.equal(lifecycle.code, "NOT_FOUND");
      assert.deepEqual(directory, []);

      const studentCompanies = await run(
        listCompanies({ actor: world.studentActor, search: "" })
      );

      const adminCompanies = await run(
        listCompanies({ actor: world.adminActor, search: "" })
      );

      assert.deepEqual(
        studentCompanies.map((row) => row.id),
        []
      );
      assert.deepEqual(
        adminCompanies.map((row) => row.id),
        [world.company.slug]
      );
    });
  });

  it("stores and removes a company logo through the active representative profile", async () => {
    const uploads: {
      bytes: Uint8Array;
      contentType: string;
      key: string;
    }[] = [];

    const storage = Layer.succeed(
      FileStorage,
      FileStorage.of({
        delete: () => Effect.void,
        downloadLink: () => Effect.succeed("/files/test"),
        upload: (input) =>
          Effect.sync(() => {
            uploads.push(input);
          }),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const world = await seedWorld(db, "logo-profile");
        const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
        const logo = Buffer.from(bytes).toString("base64");

        const updated = await run(
          updateCompanyProfile({
            actor: world.repActor,
            companyId: world.company.slug,
            profile: {
              logo,
              logoFileName: "logo.jpg",
              logoMimeType: "image/jpeg",
            },
          })
        );

        assert.equal(updated.name, world.company.registeredName);
        assert.equal(uploads.length, 1);
        assert.equal(uploads[0]?.contentType, "image/jpeg");
        assert.ok(uploads[0]?.key.startsWith("files/"));
        assert.deepEqual(uploads[0]?.bytes, bytes);

        const withLogo = await db.company.findUniqueOrThrow({
          where: { id: world.company.id },
        });

        assert.notEqual(withLogo.logoFileId, null);

        const afterLogo = await run(
          getRepresentativeCompanyProfile({ actor: world.repActor })
        );

        assert.notEqual(afterLogo?.logoFileSlug, null);

        const removed = await run(
          updateCompanyProfile({
            actor: world.repActor,
            companyId: world.company.slug,
            profile: { removeLogo: true },
          })
        );

        assert.equal(removed.name, world.company.registeredName);

        const withoutLogo = await db.company.findUniqueOrThrow({
          where: { id: world.company.id },
        });

        assert.equal(withoutLogo.logoFileId, null);
      },
      { fileStorage: storage }
    );
  });
});
