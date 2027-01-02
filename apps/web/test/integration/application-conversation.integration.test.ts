import { randomUUID } from "node:crypto";

import {
  getStudentApplicationDetail,
  listStudentDocuments,
  previewStudentApplication,
} from "@catalyst-v2/core/applications";
import { checkStoredFileAccess } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import {
  NoticeMailer,
  openInboxAttachment,
  readInboxContexts,
  readInboxList,
  readInboxThread,
  relayDueNotices,
  sendInboxMessage,
  startOrResumeInboxThread,
} from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { Effect, Layer } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * 86_400_000);

const actorOf = (
  user: { id: bigint; slug: string },
  role: Actor["role"],
  scopeId: string | null,
  scopeType: Actor["scopeType"]
) =>
  ({
    assignmentId: user.slug,
    role,
    scopeId,
    scopeType,
    userId: String(user.id),
  }) satisfies Actor;

const attachmentFor = (fileName: string) => ({
  checksumSha256: "a".repeat(64),
  fileName,
  mimeType: "application/pdf",
  sizeBytes: 1024,
  storageKey: `files/2026/06/${randomUUID()}`,
});

const seedConversationWorld = async (db: Database) => {
  const { actor: adminActor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);
  const now = new Date("2026-06-01T10:00:00.000Z");

  const makeUser = async (
    slug: string,
    role: "company_representative" | "student"
  ) =>
    await db.orm.public.User.create({
      email: `${slug}@conversation.test`,
      givenName: "Test",
      institutionId: institution,
      name: slug,
      role,
      slug,
      status: "active",
      surname: "User",
    });

  const student = await makeUser("conversation-student", "student");
  const otherStudent = await makeUser("conversation-other-student", "student");

  const representative = await makeUser(
    "conversation-representative",
    "company_representative"
  );

  const incomingRepresentative = await makeUser(
    "conversation-incoming-representative",
    "company_representative"
  );

  const otherRepresentative = await makeUser(
    "conversation-other-representative",
    "company_representative"
  );

  const resumeFile = await db.orm.public.File.create({
    mimeType: "application/pdf",
    originalFilename: "resume.pdf",
    scanStatus: "clean",
    sizeBytes: 2048n,
    slug: "conversation-resume",
    storageKey: `files/2026/06/${randomUUID()}`,
    uploadedById: student.id,
  });

  await db.orm.public.StudentProfile.createAll([
    {
      resumeFileId: resumeFile.id,
      studentId: "20263001",
      userId: student.id,
    },
    { studentId: "20263002", userId: otherStudent.id },
  ]);

  const company = await db.orm.public.Company.create({
    address: "Manila",
    contactEmail: representative.email,
    contactPhone: "02-8123-4567",
    employerUserId: representative.id,
    industry: "Technology",
    institutionId: institution,
    registeredName: "Conversation Test Company",
    slug: "conversation-test-company",
    source: "employer_registered",
    status: "verified",
  });

  await db.orm.public.CompanyRepresentative.create({
    companyId: company.id,
    email: representative.email,
    fullName: representative.name,
    isAuthorizedRepresentative: true,
    slug: "conversation-representative-member",
    status: "active",
    userId: representative.id,
  });

  const otherCompany = await db.orm.public.Company.create({
    address: "Cebu City",
    contactEmail: otherRepresentative.email,
    contactPhone: "02-8123-9999",
    employerUserId: otherRepresentative.id,
    industry: "Finance",
    institutionId: institution,
    registeredName: "Other Conversation Company",
    slug: "other-conversation-company",
    source: "employer_registered",
    status: "verified",
  });

  await db.orm.public.CompanyRepresentative.create({
    companyId: otherCompany.id,
    email: otherRepresentative.email,
    fullName: otherRepresentative.name,
    isAuthorizedRepresentative: true,
    slug: "conversation-other-representative-member",
    status: "active",
    userId: otherRepresentative.id,
  });

  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: "2026-1-conversation",
    endDate: addDays(now, 180).toISOString().slice(0, 10),
    institutionId: institution,
    name: "2026-2027 Conversation Term",
    semester: "first",
    slug: "conversation-term",
    startDate: addDays(now, -30).toISOString().slice(0, 10),
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId: institution,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: "conversation-bsit",
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: "conversation-bsit-3a",
    termId: term.id,
    yearLevel: 3,
  });

  await db.orm.public.Enrollment.create({
    programId: program.id,
    sectionId: section.id,
    slug: "conversation-enrollment",
    status: "enrolled",
    studentId: student.id,
    termId: term.id,
    yearLevel: 3,
  });

  const posting = await db.orm.public.Posting.create({
    allowReapply: true,
    applicationRequirements: [
      {
        instructions: "Upload a short portfolio PDF.",
        key: "portfolio",
        label: "Portfolio",
      },
    ],
    availableSlots: 4,
    companyId: company.id,
    createdById: representative.id,
    deadline: addDays(now, 400).toISOString().slice(0, 10),
    description: "Build and test software applications with the team.",
    eligibleAllPrograms: true,
    location: "Manila",
    positionTitle: "OJT Developer",
    publishedAt: now,
    slug: "conversation-posting",
    status: "published",
    workArrangement: "onsite",
  });

  const createApplication = async (
    slug: string,
    input: {
      status?:
        | "submitted"
        | "under_review"
        | "shortlisted"
        | "offered"
        | "offer_accepted"
        | "offer_declined"
        | "rejected"
        | "withdrawn"
        | "closed"
        | "expired";
      postingId?: bigint;
      studentId?: bigint;
    } = {}
  ) =>
    await db.orm.public.Application.create({
      acknowledgmentText: "I agree to share my application.",
      acknowledgmentVersion: "1",
      acknowledgedAt: now,
      appliedAt: now,
      documentsSnapshot: {
        entries: [
          {
            documentId: resumeFile.slug,
            fileName: resumeFile.originalFilename,
            key: "resume",
            kind: "resume",
            label: "Resume",
            requirementKey: null,
            uploadedAt: now.toISOString(),
          },
        ],
      },
      postingId: input.postingId ?? posting.id,
      resumeFileId: resumeFile.id,
      slug,
      status: input.status ?? "submitted",
      studentId: input.studentId ?? student.id,
    });

  const replaceRepresentative = async () => {
    await db.orm.public.Company.where({ id: company.id }).updateFirst({
      employerUserId: incomingRepresentative.id,
      vacantAt: null,
    });
    await db.orm.public.CompanyRepresentative.where({
      companyId: company.id,
      userId: representative.id,
    }).updateAndCount({
      isAuthorizedRepresentative: false,
      status: "replaced",
      validTo: now,
    });
    await db.orm.public.CompanyRepresentative.create({
      companyId: company.id,
      email: incomingRepresentative.email,
      fullName: incomingRepresentative.name,
      isAuthorizedRepresentative: true,
      slug: "conversation-incoming-representative-member",
      status: "active",
      userId: incomingRepresentative.id,
    });
  };

  return {
    adminActor,
    company,
    createApplication,
    incomingRepresentative,
    incomingRepresentativeActor: actorOf(
      incomingRepresentative,
      "company_representative",
      company.slug,
      "company"
    ),
    institutionId,
    now,
    otherRepresentativeActor: actorOf(
      otherRepresentative,
      "company_representative",
      otherCompany.slug,
      "company"
    ),
    otherStudentActor: actorOf(
      otherStudent,
      "student",
      institutionId,
      "institution"
    ),
    posting,
    replaceRepresentative,
    representative,
    representativeActor: actorOf(
      representative,
      "company_representative",
      company.slug,
      "company"
    ),
    resumeFile,
    student,
    studentActor: actorOf(student, "student", institutionId, "institution"),
  };
};

const startConversation = (actor: Actor, slug: string, now: Date) =>
  startOrResumeInboxThread({
    actor,
    now,
    subjectSlug: slug,
    subjectType: "internship_application",
  });

const threadSlugOf = async (
  run: <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>,
  actor: Actor,
  slug: string,
  now: Date
) => {
  const started = await run(startConversation(actor, slug, now));

  if (started.kind !== "thread") {
    throw new Error(`Conversation did not start: ${started.reason}`);
  }

  return started.slug;
};

const startOutcome = (result: {
  readonly created?: boolean;
  readonly kind: string;
  readonly label?: string;
  readonly slug?: string;
}) =>
  result.kind === "thread"
    ? {
        created: result.created,
        kind: result.kind,
        label: result.label,
        slugPresent: (result.slug ?? "").length > 0,
      }
    : { kind: result.kind };

describe("application conversations", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("opens and resumes one application conversation from either side", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedConversationWorld(db);

      const application = await world.createApplication(
        "conversation-application-one"
      );

      const studentStart = await run(
        startConversation(world.studentActor, application.slug, world.now)
      );

      const representativeStart = await run(
        startConversation(
          world.representativeActor,
          application.slug,
          world.now
        )
      );

      const studentResume = await run(
        startConversation(world.studentActor, application.slug, world.now)
      );

      expect({
        student: startOutcome(studentStart),
        representative: startOutcome(representativeStart),
        resume: startOutcome(studentResume),
      }).toStrictEqual({
        student: {
          created: true,
          kind: "thread",
          label: "Conversation Test Company · OJT Developer",
          slugPresent: true,
        },
        representative: {
          created: false,
          kind: "thread",
          label: "Conversation Test Company · OJT Developer",
          slugPresent: true,
        },
        resume: {
          created: false,
          kind: "thread",
          label: "Conversation Test Company · OJT Developer",
          slugPresent: true,
        },
      });

      const threadSlug = await threadSlugOf(
        run,
        world.studentActor,
        application.slug,
        world.now
      );

      const threads = await db.orm.public.CommunicationThread.where({
        subjectId: application.id,
        subjectType: "internship_application",
      }).all();

      expect(threads).toHaveLength(1);

      const sent = await run(
        sendInboxMessage({
          actor: world.studentActor,
          attachments: [],
          body: "Can we discuss the schedule?",
          nonce: "conversation-message-one",
          now: world.now,
          threadSlug,
        })
      );

      await run(
        sendInboxMessage({
          actor: world.representativeActor,
          attachments: [],
          body: "Yes, the schedule is flexible.",
          nonce: "conversation-message-two",
          now: world.now,
          threadSlug,
        })
      );

      const representativeView = await run(
        readInboxThread({
          actor: world.representativeActor,
          now: world.now,
          threadSlug,
        })
      );

      const studentView = await run(
        readInboxThread({
          actor: world.studentActor,
          now: world.now,
          threadSlug,
        })
      );

      const studentList = await run(
        readInboxList({
          actor: world.studentActor,
          category: null,
          search: null,
          view: null,
        })
      );

      const representativeList = await run(
        readInboxList({
          actor: world.representativeActor,
          category: null,
          search: null,
          view: null,
        })
      );

      const contexts = await run(
        readInboxContexts({ actor: world.representativeActor })
      );

      expect({
        duplicate: sent.duplicate,
        representativeBodies: representativeView.messages.map(
          (message) => message.body
        ),
        studentBodies: studentView.messages.map((message) => message.body),
        canReply: representativeView.canReply,
        studentListed: studentList.items.some(
          (item) => item.slug === threadSlug
        ),
        representativeListed: representativeList.items.some(
          (item) => item.slug === threadSlug
        ),
        contextListed: contexts.some(
          (context) => context.subjectSlug === application.slug
        ),
      }).toStrictEqual({
        duplicate: false,
        representativeBodies: [
          "Can we discuss the schedule?",
          "Yes, the schedule is flexible.",
        ],
        studentBodies: [
          "Can we discuss the schedule?",
          "Yes, the schedule is flexible.",
        ],
        canReply: true,
        studentListed: true,
        representativeListed: true,
        contextListed: true,
      });
    });
  });

  it("lists several application threads with batched counts and contexts", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedConversationWorld(db);
      const createPosting = async (slug: string) =>
        await db.orm.public.Posting.create({
          allowReapply: true,
          applicationRequirements: world.posting.applicationRequirements,
          availableSlots: 4,
          companyId: world.posting.companyId,
          createdById: world.posting.createdById,
          deadline: world.posting.deadline,
          description: world.posting.description,
          eligibleAllPrograms: true,
          location: world.posting.location,
          positionTitle: world.posting.positionTitle,
          publishedAt: world.posting.publishedAt,
          slug,
          status: "published",
          workArrangement: world.posting.workArrangement,
        });
      const secondPosting = await createPosting(
        "conversation-batch-posting-two"
      );
      const thirdPosting = await createPosting(
        "conversation-batch-posting-three"
      );
      const first = await world.createApplication("conversation-batch-one");
      const second = await world.createApplication("conversation-batch-two", {
        postingId: secondPosting.id,
      });
      await world.createApplication("conversation-batch-three", {
        postingId: thirdPosting.id,
      });

      const firstSlug = await threadSlugOf(
        run,
        world.studentActor,
        first.slug,
        world.now
      );
      const secondSlug = await threadSlugOf(
        run,
        world.studentActor,
        second.slug,
        world.now
      );
      const firstReplyAt = new Date(world.now.getTime() + 60_000);
      const secondReplyAt = new Date(world.now.getTime() + 120_000);

      await run(
        sendInboxMessage({
          actor: world.representativeActor,
          attachments: [],
          body: "First application reply",
          nonce: "conversation-batch-reply-one",
          now: firstReplyAt,
          threadSlug: firstSlug,
        })
      );
      await run(
        sendInboxMessage({
          actor: world.representativeActor,
          attachments: [],
          body: "Second application reply",
          nonce: "conversation-batch-reply-two",
          now: secondReplyAt,
          threadSlug: secondSlug,
        })
      );

      const list = await run(
        readInboxList({
          actor: world.studentActor,
          category: null,
          search: null,
          view: null,
        })
      );
      const contexts = await run(
        readInboxContexts({ actor: world.studentActor })
      );

      expect(
        list.items.map((item) => ({
          slug: item.slug,
          unreadCount: item.unreadCount,
        }))
      ).toStrictEqual([
        { slug: secondSlug, unreadCount: 1 },
        { slug: firstSlug, unreadCount: 1 },
      ]);

      expect(
        contexts
          .map((context) => ({
            existingThreadSlug: context.existingThreadSlug,
            subjectSlug: context.subjectSlug,
          }))
          .toSorted((left, right) =>
            left.subjectSlug.localeCompare(right.subjectSlug)
          )
      ).toStrictEqual(
        [
          { existingThreadSlug: firstSlug, subjectSlug: first.slug },
          { existingThreadSlug: secondSlug, subjectSlug: second.slug },
          {
            existingThreadSlug: null,
            subjectSlug: "conversation-batch-three",
          },
        ].toSorted((left, right) =>
          left.subjectSlug.localeCompare(right.subjectSlug)
        )
      );
    });
  });

  it("keeps separate attempts in separate conversations", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedConversationWorld(db);
      const first = await world.createApplication("conversation-attempt-one");

      const firstSlug = await threadSlugOf(
        run,
        world.studentActor,
        first.slug,
        world.now
      );

      await db.orm.public.Application.where({ id: first.id }).updateFirst({
        status: "rejected",
      });

      const second = await world.createApplication("conversation-attempt-two");

      const secondSlug = await threadSlugOf(
        run,
        world.studentActor,
        second.slug,
        world.now
      );

      const threads = await db.orm.public.CommunicationThread.where((x) =>
        x.subjectId.in([first.id, second.id])
      )
        .where({ subjectType: "internship_application" })
        .all();

      expect({
        different: firstSlug !== secondSlug,
        threads: threads.length,
      }).toStrictEqual({ different: true, threads: 2 });
    });
  });

  it("denies wrong accounts, former representatives and vacancy access", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedConversationWorld(db);

      const application = await world.createApplication(
        "conversation-access-application"
      );

      const threadSlug = await threadSlugOf(
        run,
        world.studentActor,
        application.slug,
        world.now
      );

      const sent = await run(
        sendInboxMessage({
          actor: world.studentActor,
          attachments: [attachmentFor("conversation-access.pdf")],
          body: "Initial application message",
          nonce: "conversation-access-message",
          now: world.now,
          threadSlug,
        })
      );

      const attachmentId = sent.message.attachments[0]?.id ?? "";

      const wrongStudentRead = await run(
        outcomeOf(
          readInboxThread({
            actor: world.otherStudentActor,
            now: world.now,
            threadSlug,
          })
        )
      );

      const wrongRepresentativeStart = await run(
        startConversation(
          world.otherRepresentativeActor,
          application.slug,
          world.now
        )
      );

      const wrongRepresentativeRead = await run(
        outcomeOf(
          readInboxThread({
            actor: world.otherRepresentativeActor,
            now: world.now,
            threadSlug,
          })
        )
      );

      const wrongRepresentativeReply = await run(
        outcomeOf(
          sendInboxMessage({
            actor: world.otherRepresentativeActor,
            attachments: [],
            body: "Unauthorized reply",
            nonce: "conversation-wrong-reply",
            now: world.now,
            threadSlug,
          })
        )
      );

      expect({
        wrongStudentRead: wrongStudentRead.code,
        wrongRepresentativeStart: wrongRepresentativeStart.kind,
        wrongRepresentativeRead: wrongRepresentativeRead.code,
        wrongRepresentativeReply: wrongRepresentativeReply.code,
      }).toStrictEqual({
        wrongStudentRead: "NOT_FOUND",
        wrongRepresentativeStart: "unavailable",
        wrongRepresentativeRead: "NOT_FOUND",
        wrongRepresentativeReply: "NOT_FOUND",
      });

      await world.replaceRepresentative();

      const formerRead = await run(
        outcomeOf(
          readInboxThread({
            actor: world.representativeActor,
            now: world.now,
            threadSlug,
          })
        )
      );

      const formerReply = await run(
        outcomeOf(
          sendInboxMessage({
            actor: world.representativeActor,
            attachments: [],
            body: "Former representative reply",
            nonce: "conversation-former-reply",
            now: world.now,
            threadSlug,
          })
        )
      );

      const formerAttachment = await run(
        outcomeOf(
          openInboxAttachment({
            actor: world.representativeActor,
            fileId: attachmentId,
            threadSlug,
          })
        )
      );

      const incomingStart = await run(
        startConversation(
          world.incomingRepresentativeActor,
          application.slug,
          world.now
        )
      );

      expect({
        formerRead: formerRead.code,
        formerReply: formerReply.code,
        formerAttachment: formerAttachment.code,
        incomingSlug:
          incomingStart.kind === "thread"
            ? incomingStart.slug === threadSlug && !incomingStart.created
            : false,
      }).toStrictEqual({
        formerRead: "NOT_FOUND",
        formerReply: "NOT_FOUND",
        formerAttachment: "NOT_FOUND",
        incomingSlug: true,
      });

      const incomingView = await run(
        readInboxThread({
          actor: world.incomingRepresentativeActor,
          now: world.now,
          threadSlug,
        })
      );

      const oldParticipant = await db.orm.public.ThreadParticipant.where((x) =>
        x.thread.some((r) => r.slug.eq(threadSlug))
      )
        .where({ userId: world.representative.id })
        .first();

      expect({
        oldParticipant: oldParticipant !== null,
        oldParticipantListed: incomingView.participants.some(
          (participant) =>
            participant.userId === String(world.representative.id)
        ),
        incomingParticipantListed: incomingView.participants.some(
          (participant) =>
            participant.userId === String(world.incomingRepresentative.id)
        ),
      }).toStrictEqual({
        oldParticipant: false,
        oldParticipantListed: false,
        incomingParticipantListed: true,
      });

      await db.orm.public.Company.where({ id: world.company.id }).updateFirst({
        employerUserId: null,
        vacantAt: world.now,
      });

      const vacancyRepresentativeRead = await run(
        outcomeOf(
          readInboxThread({
            actor: world.incomingRepresentativeActor,
            now: world.now,
            threadSlug,
          })
        )
      );

      const vacancyStudentRead = await run(
        readInboxThread({
          actor: world.studentActor,
          now: world.now,
          threadSlug,
        })
      );

      const externalStart = await run(
        startOrResumeInboxThread({
          actor: world.incomingRepresentativeActor,
          now: world.now,
          subjectSlug: "external-request-slug",
          subjectType: "external_placement_request",
        })
      );

      expect({
        vacancyRepresentativeRead: vacancyRepresentativeRead.code,
        vacancyStudentCanReply: vacancyStudentRead.canReply,
        externalStart: externalStart.kind,
      }).toStrictEqual({
        vacancyRepresentativeRead: "NOT_FOUND",
        vacancyStudentCanReply: false,
        externalStart: "unavailable",
      });
    });
  });

  it("denies summary-only attempts to representatives and blocks takedown replies", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedConversationWorld(db);

      const application = await world.createApplication(
        "conversation-summary-application"
      );

      const threadSlug = await threadSlugOf(
        run,
        world.studentActor,
        application.slug,
        world.now
      );

      const sent = await run(
        sendInboxMessage({
          actor: world.studentActor,
          attachments: [attachmentFor("conversation-summary.pdf")],
          body: "Initial application message",
          nonce: "conversation-summary-message",
          now: world.now,
          threadSlug,
        })
      );

      const attachmentId = sent.message.attachments[0]?.id ?? "";
      const statuses = ["rejected", "withdrawn", "closed", "expired"] as const;

      const summaryResult = async (status: (typeof statuses)[number]) => {
        await db.orm.public.Application.where({
          id: application.id,
        }).updateFirst({ status });

        const representativeRead = await run(
          outcomeOf(
            readInboxThread({
              actor: world.representativeActor,
              now: world.now,
              threadSlug,
            })
          )
        );

        const representativeReply = await run(
          outcomeOf(
            sendInboxMessage({
              actor: world.representativeActor,
              attachments: [],
              body: "Reply after summary only",
              nonce: `conversation-summary-rep-${status}`,
              now: world.now,
              threadSlug,
            })
          )
        );

        const representativeAttachment = await run(
          outcomeOf(
            openInboxAttachment({
              actor: world.representativeActor,
              fileId: attachmentId,
              threadSlug,
            })
          )
        );

        const studentRead = await run(
          readInboxThread({
            actor: world.studentActor,
            now: world.now,
            threadSlug,
          })
        );

        const studentReply = await run(
          outcomeOf(
            sendInboxMessage({
              actor: world.studentActor,
              attachments: [],
              body: "Student reply after closure",
              nonce: `conversation-summary-student-${status}`,
              now: world.now,
              threadSlug,
            })
          )
        );

        const studentAttachment = await run(
          openInboxAttachment({
            actor: world.studentActor,
            fileId: attachmentId,
            threadSlug,
          })
        );

        return {
          status,
          representativeRead: representativeRead.code,
          representativeReply: representativeReply.code,
          representativeAttachment: representativeAttachment.code,
          studentCanReply: studentRead.canReply,
          studentReply: studentReply.code,
          studentAttachment: studentAttachment.fileName.length > 0,
        };
      };

      const results = [
        await summaryResult("rejected"),
        await summaryResult("withdrawn"),
        await summaryResult("closed"),
        await summaryResult("expired"),
      ];

      expect(results).toStrictEqual(
        statuses.map((status) => ({
          status,
          representativeRead: "NOT_FOUND",
          representativeReply: "NOT_FOUND",
          representativeAttachment: "NOT_FOUND",
          studentCanReply: false,
          studentReply: "CONFLICT",
          studentAttachment: true,
        }))
      );

      await db.orm.public.Application.where({ id: application.id }).updateFirst(
        { status: "submitted" }
      );
      await db.orm.public.Posting.where({ id: world.posting.id }).updateFirst({
        takedownStatus: "taken_down",
      });

      const takedownRepresentative = await run(
        readInboxThread({
          actor: world.representativeActor,
          now: world.now,
          threadSlug,
        })
      );

      const takedownReply = await run(
        outcomeOf(
          sendInboxMessage({
            actor: world.representativeActor,
            attachments: [],
            body: "Reply during takedown",
            nonce: "conversation-takedown-reply",
            now: world.now,
            threadSlug,
          })
        )
      );

      expect({
        takedownCanReply: takedownRepresentative.canReply,
        takedownReply: takedownReply.code,
      }).toStrictEqual({
        takedownCanReply: false,
        takedownReply: "CONFLICT",
      });
    });
  });

  it("scopes message attachments to current participants", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedConversationWorld(db);

      const application = await world.createApplication(
        "conversation-attachment-application"
      );

      const threadSlug = await threadSlugOf(
        run,
        world.studentActor,
        application.slug,
        world.now
      );

      const sent = await run(
        sendInboxMessage({
          actor: world.studentActor,
          attachments: [attachmentFor("portfolio.pdf")],
          body: "Here is a discussion copy of my portfolio.",
          nonce: "conversation-attachment-message",
          now: world.now,
          threadSlug,
        })
      );

      const [attachment] = sent.message.attachments;

      if (attachment === undefined) {
        return;
      }

      const studentAttachment = await run(
        openInboxAttachment({
          actor: world.studentActor,
          fileId: attachment.id,
          threadSlug,
        })
      );

      const representativeAttachment = await run(
        openInboxAttachment({
          actor: world.representativeActor,
          fileId: attachment.id,
          threadSlug,
        })
      );

      const wrongThreadAttachment = await run(
        outcomeOf(
          openInboxAttachment({
            actor: world.representativeActor,
            fileId: attachment.id,
            threadSlug: "inbox-missing-thread",
          })
        )
      );

      const fileRow = await db.orm.public.File.where({
        slug: attachment.id,
      }).firstOrThrow();

      const representativeStoredFile = await run(
        checkStoredFileAccess({
          actor: world.representativeActor,
          storageKey: fileRow.storageKey,
        })
      );

      const wrongRepresentativeStoredFile = await run(
        checkStoredFileAccess({
          actor: world.otherRepresentativeActor,
          storageKey: fileRow.storageKey,
        })
      );

      expect({
        studentFile: studentAttachment.fileName,
        representativeFile: representativeAttachment.fileName,
        wrongThread: wrongThreadAttachment.code,
        representativeStoredFile,
        wrongRepresentativeStoredFile,
      }).toStrictEqual({
        studentFile: "portfolio.pdf",
        representativeFile: "portfolio.pdf",
        wrongThread: "NOT_FOUND",
        representativeStoredFile: true,
        wrongRepresentativeStoredFile: false,
      });

      await db.orm.public.File.where({ id: fileRow.id }).updateFirst({
        scanStatus: "infected",
      });

      const infectedAttachment = await run(
        outcomeOf(
          openInboxAttachment({
            actor: world.representativeActor,
            fileId: attachment.id,
            threadSlug,
          })
        )
      );

      expect(infectedAttachment.code).toBe("NOT_FOUND");
    });
  });

  it("keeps message attachments separate from formal application requirements", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedConversationWorld(db);

      const application = await world.createApplication(
        "conversation-requirement-application"
      );

      const threadSlug = await threadSlugOf(
        run,
        world.studentActor,
        application.slug,
        world.now
      );

      const beforeDetail = await run(
        getStudentApplicationDetail({
          actor: world.studentActor,
          applicationId: application.slug,
        })
      );

      const previewInput = {
        actor: world.studentActor,
        postingId: world.posting.slug,
        resumeDocumentId: world.resumeFile.slug,
      };

      const beforePreview = await run(previewStudentApplication(previewInput));

      const sent = await run(
        sendInboxMessage({
          actor: world.studentActor,
          attachments: [attachmentFor("portfolio.pdf")],
          body: "Discussion copy only.",
          nonce: "conversation-requirement-message",
          now: world.now,
          threadSlug,
        })
      );

      const [attachment] = sent.message.attachments;

      if (attachment === undefined) {
        return;
      }

      const afterDetail = await run(
        getStudentApplicationDetail({
          actor: world.studentActor,
          applicationId: application.slug,
        })
      );

      const afterPreview = await run(previewStudentApplication(previewInput));

      const library = await run(
        listStudentDocuments({ actor: world.studentActor })
      );

      const storedApplication = await db.orm.public.Application.where({
        id: application.id,
      }).firstOrThrow();

      const portfolioBefore = beforePreview.documents.find(
        (document) => document.requirement.key === "portfolio"
      );

      const portfolioAfter = afterPreview.documents.find(
        (document) => document.requirement.key === "portfolio"
      );

      expect({
        detailUnchanged:
          afterDetail.submittedDocuments
            .map((document) => document.id)
            .join(",") ===
          beforeDetail.submittedDocuments
            .map((document) => document.id)
            .join(","),
        attachmentNotSubmitted: afterDetail.submittedDocuments.some(
          (document) => document.id === attachment.id
        ),
        attachmentNotInLibrary: library.others.some(
          (document) => document.id === attachment.id
        ),
        resumeFileUnchanged:
          storedApplication.resumeFileId === world.resumeFile.id,
        snapshotUnchanged:
          JSON.stringify(storedApplication.documentsSnapshot) ===
          JSON.stringify(application.documentsSnapshot),
        portfolioBeforeSatisfied: portfolioBefore?.satisfied,
        portfolioAfterSatisfied: portfolioAfter?.satisfied,
        previewReady: afterPreview.ready,
      }).toStrictEqual({
        detailUnchanged: true,
        attachmentNotSubmitted: false,
        attachmentNotInLibrary: false,
        resumeFileUnchanged: true,
        snapshotUnchanged: true,
        portfolioBeforeSatisfied: false,
        portfolioAfterSatisfied: false,
        previewReady: false,
      });
    });
  });

  it("sends generic message notices without body or attachment metadata", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedConversationWorld(db);

      const application = await world.createApplication(
        "conversation-notice-application"
      );

      const threadSlug = await threadSlugOf(
        run,
        world.studentActor,
        application.slug,
        world.now
      );

      await run(
        sendInboxMessage({
          actor: world.studentActor,
          attachments: [attachmentFor("private-file.pdf")],
          body: "CONFIDENTIAL-MESSAGE-BODY",
          nonce: "conversation-notice-message",
          now: world.now,
          threadSlug,
        })
      );
      await run(
        sendInboxMessage({
          actor: world.studentActor,
          attachments: [attachmentFor("private-file.pdf")],
          body: "CONFIDENTIAL-MESSAGE-BODY",
          nonce: "conversation-notice-message",
          now: world.now,
          threadSlug,
        })
      );

      const representativeNotices = await db.orm.public.Notification.where({
        recipientId: world.representative.id,
      }).all();

      const studentNotices = await db.orm.public.Notification.where({
        recipientId: world.student.id,
      }).all();

      const representativeJobs = await db.orm.public.Job.where({
        subjectType: "notification",
      })
        .where((x) =>
          x.subjectId.in(representativeNotices.map((notice) => notice.id))
        )
        .all();

      const [notice] = representativeNotices;

      expect({
        representativeNotices: representativeNotices.length,
        studentNotices: studentNotices.length,
        representativeJobs: representativeJobs.length,
        type: notice?.notificationType,
        subjectType: notice?.subjectType,
        subjectSlug: notice?.subjectSlug,
        title: notice?.title,
        body: notice?.body,
        payload: representativeJobs[0]?.payload,
      }).toStrictEqual({
        representativeNotices: 1,
        studentNotices: 0,
        representativeJobs: 1,
        type: "new_message",
        subjectType: "internship_application",
        subjectSlug: application.slug,
        title: "New message in Catalyst",
        body: "You have a new message in an authorized conversation. Open Catalyst to read it.",
        payload: {
          recipientEmail: world.representative.email,
          template: "representative_message_received",
          variables: {},
        },
      });

      await run(
        sendInboxMessage({
          actor: world.representativeActor,
          attachments: [],
          body: "REPRESENTATIVE-PRIVATE-REPLY",
          nonce: "conversation-reply-notice",
          now: world.now,
          threadSlug,
        })
      );

      const studentNotice = await db.orm.public.Notification.where({
        recipientId: world.student.id,
      }).firstOrThrow();

      expect({
        title: studentNotice.title,
        body: studentNotice.body,
        notificationType: studentNotice.notificationType,
      }).toStrictEqual({
        title: "New message in Catalyst",
        body: "You have a new message in an authorized conversation. Open Catalyst to read it.",
        notificationType: "new_message",
      });
    });
  });

  it("honors the message email setting and rechecks recipients before dispatch", async () => {
    const sentEmails: string[] = [];

    const mailer = Layer.succeed(
      NoticeMailer,
      NoticeMailer.of({
        send: (message) =>
          Effect.sync(() => {
            sentEmails.push(message.to);
          }),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const world = await seedConversationWorld(db);

        const application = await world.createApplication(
          "conversation-email-application"
        );

        const threadSlug = await threadSlugOf(
          run,
          world.studentActor,
          application.slug,
          world.now
        );

        await db.orm.public.SystemSetting.create({
          settingKey: "notifications.message_email_enabled",
          settingValue: false,
        });

        await run(
          sendInboxMessage({
            actor: world.studentActor,
            attachments: [],
            body: "Message with email disabled",
            nonce: "conversation-email-off",
            now: world.now,
            threadSlug,
          })
        );

        const firstNotice = await db.orm.public.Notification.where({
          recipientId: world.representative.id,
        }).firstOrThrow();

        const firstJobs = await db.orm.public.Job.where({
          subjectId: firstNotice.id,
          subjectType: "notification",
        }).all();

        expect(firstJobs).toHaveLength(0);

        await db.orm.public.SystemSetting.where({
          settingKey: "notifications.message_email_enabled",
        }).updateFirst({ settingValue: true });

        await run(
          sendInboxMessage({
            actor: world.studentActor,
            attachments: [],
            body: "Message queued for the outgoing representative",
            nonce: "conversation-email-stale",
            now: world.now,
            threadSlug,
          })
        );

        await world.replaceRepresentative();
        await run(relayDueNotices({ now: new Date(Date.now() + 60_000) }));

        const latestNotice = await db.orm.public.Notification.where({
          recipientId: world.representative.id,
          subjectSlug: application.slug,
        })
          .orderBy((x) => x.id.desc())
          .firstOrThrow();

        const staleJob = await db.orm.public.Job.where({
          subjectId: latestNotice.id,
          subjectType: "notification",
        })
          .orderBy((x) => x.id.desc())
          .firstOrThrow();

        expect({
          outgoingEmailSent: sentEmails.includes(world.representative.email),
          staleStatus: staleJob.status,
          staleError: staleJob.lastError,
        }).toStrictEqual({
          outgoingEmailSent: false,
          staleStatus: "failed",
          staleError: "recipient unavailable",
        });
      },
      { noticeMailer: mailer }
    );
  });
});
