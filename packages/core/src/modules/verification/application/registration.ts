import { Buffer } from "node:buffer";

import { resolveDuplicateSchema } from "@core/modules/verification/verification.contract";
import type { Actor } from "@core/shared/actor";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Option, Schema } from "effect";
import jpeg from "jpeg-js";

import {
  findDuplicateCandidates,
  readDuplicateComparison,
  syncDuplicateCandidates,
} from "./duplicates";
import { principal, transaction, transition } from "./queue";

export const registrationLabels = {
  companyName: "Legal name",
  registrationNumber: "Registration number",
  organizationType: "Organization type",
  industry: "Industry",
  address: "Registered address",
  city: "City",
  province: "Province",
  contactEmail: "Company email",
  contactPhone: "Company phone",
  branches: "Branch locations",
  fullName: "Representative name",
  jobTitle: "Job title",
  business: "Business evidence",
  authority: "Authority evidence",
};

const keys = Object.keys(registrationLabels);
const files = ["business", "authority"];
const fieldsSchema = Schema.Record(Schema.String, Schema.String);

type Fields = Record<string, string>;

const read = (value: string | null | undefined) =>
  Option.getOrElse(
    Schema.decodeUnknownOption(Schema.fromJsonString(fieldsSchema))(value),
    () => Object.fromEntries<string>([])
  );

const publicFields = (fields: Fields) =>
  Object.fromEntries(
    Object.entries(fields).filter(([key]) => !files.includes(key))
  );

const branches = (fields: Fields) => [
  ...new Set(
    (fields["branches"] ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
  ),
];

const limits = new Map(
  Object.entries({
    contactPhone: 30,
    companyName: 255,
    contactEmail: 254,
    fullName: 150,
    branches: 5000,
    business: 1_600_000,
    authority: 1_600_000,
    address: 500,
  })
);

const missing = (fields: Fields) =>
  keys.filter((key) => {
    const value = fields[key]?.trim() ?? "";

    return (
      value === "" ||
      value.length > (limits.get(key) ?? 100) ||
      (key === "contactEmail" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value))
    );
  });

const incomplete = (fields: Fields) =>
  missing(fields).length > 0 ||
  fields["declaration"] !== "Confirmed" ||
  branches(fields).length === 0;

const preview = (value: string) =>
  Effect.try(() => {
    const { data, width, height } = jpeg.decode(Buffer.from(value, "base64"), {
      useTArray: true,
      maxResolutionInMP: 4,
      maxMemoryUsageInMB: 64,
      tolerantDecoding: false,
    });

    return jpeg.encode({ data, width, height }, 80).data.toString("base64");
  }).pipe(Effect.orElseSucceed(() => ""));

export const businessPreview = (value: string) =>
  value.length > 1_600_000 ? Effect.succeed("") : preview(value);

export const proposalLabels = Object.fromEntries(
  Object.entries(registrationLabels).filter(([key]) =>
    [
      "companyName",
      "industry",
      "address",
      "contactEmail",
      "contactPhone",
      "business",
    ].includes(key)
  )
);

const proposalLocation = (address: string) =>
  address.split(",").at(-1)?.trim() ?? "";

const correctedBusiness = (business: string, previous: Fields) =>
  business || (previous["business"] ?? "");

export const proposalHistory = (actor: Actor, reference: string) =>
  transaction(async (db) => {
    if (actor.role !== "student") {
      return [];
    }

    const student = await principal(db, actor);

    if (!student || student.institutionId === null) {
      return [];
    }

    const events = await db.verificationEvent.findMany({
      where: {
        reference,
        request: {
          kind: "proposal",
          applicantId: student.id,
          institutionId: student.institutionId,
        },
        action: {
          in: [
            "submit",
            "revision",
            "resubmit",
            "approve",
            "reject",
            "withdraw",
          ],
        },
      },
      orderBy: { id: "asc" },
    });

    return events.map((event) => {
      const fields = read(event.text);

      const feedback = Object.entries(proposalLabels)
        .filter(([key]) => Boolean(fields[key]))
        .map(([key, label]) => `${label}: ${fields[key]}`);

      const message =
        new Map([
          ["submit", "Host submitted"],
          ["resubmit", "Corrections submitted"],
          ["withdraw", "Request withdrawn"],
        ]).get(event.action) ??
        fields["message"] ??
        "Host reviewed";

      return [message, ...feedback, fields["summary"]]
        .filter(Boolean)
        .join("\n");
    });
  });

export const withdrawProposal = async (
  db: DatabaseClient,
  applicantId: bigint,
  reference: string
) => {
  const result = await db.verificationRequest.updateMany({
    where: { reference, kind: "proposal", applicantId, completedAt: null },
    data: {
      version: { increment: 1 },
      completedAt: new Date(),
      status: "withdrawn",
      activityAt: null,
    },
  });

  if (result.count) {
    await db.verificationEvent.create({
      data: { reference, action: "withdraw", actorId: applicantId },
    });
  }
};

export const enqueueProposal = async (
  db: DatabaseClient,
  actor: Actor,
  reference: string,
  companyId: bigint,
  business: string
) => {
  const student = await principal(db, actor);

  if (
    actor.role !== "student" ||
    student === null ||
    student.institutionId === null
  ) {
    return false;
  }

  const applicantId = student.id;
  const { institutionId } = student;

  const company = await db.company.findFirst({
    where: {
      id: companyId,
      submittedById: applicantId,
      institutionId,
      source: "student_submitted",
      status: "pending_verification",
      employerUserId: null,
      archivedAt: null,
      externalPlacementRequests: {
        some: {
          slug: reference,
          studentId: applicantId,
          status: "submitted",
          companyReviewStatus: "pending",
        },
      },
    },
  });

  if (!company) {
    return false;
  }

  const prior = await versionFor(db, reference);

  const current = await db.verificationRequest.findUnique({
    where: { reference },
  });

  const previous = read(prior?.payload);

  const feedback = await db.verificationEvent.findFirst({
    where: { reference, action: "revision" },
    orderBy: { id: "desc" },
  });

  const returned = read(feedback?.text);

  const fields = {
    companyName: company.registeredName,
    industry: company.industry,
    address: company.address,
    contactEmail: company.contactEmail,
    contactPhone: company.contactPhone,
    business: correctedBusiness(business, previous),
  };

  if (
    !fields.business ||
    Object.entries(fields).some(
      ([key, value]) => Boolean(returned[key]) && previous[key] === value
    )
  ) {
    return false;
  }

  const candidateFields = {
    ...fields,
    registrationNumber: company.registrationNumber ?? "",
  };

  const candidates = await findDuplicateCandidates(db, {
    ...candidateFields,
    excludeCompanyId: companyId,
    institutionId,
  });

  const now = new Date();

  const details = {
    companyName: fields.companyName,
    industry: fields.industry,
    city: proposalLocation(fields.address),
    province: "",
    organizationType: "",
    missing: [],
    duplicates: [...new Set(candidates.map((c) => c.registeredName))],
  };

  if (current) {
    if (
      current.kind !== "proposal" ||
      current.institutionId !== institutionId ||
      prior?.companyId !== companyId
    ) {
      return false;
    }

    const next = await transition(
      db,
      current,
      actor,
      { action: "resubmit", reference },
      now
    );

    if (!next) {
      return false;
    }

    await db.verificationRequest.update({
      where: { reference, version: current.version },
      data: {
        ...details,
        ...next,
        version: { increment: 1 },
        resubmittedAt: now,
        activityAt: next.ownerId === null ? null : now,
        reminded: false,
      },
    });
  } else {
    await db.verificationRequest.create({
      data: {
        ...details,
        reference,
        institutionId,
        applicantId,
        kind: "proposal",
      },
    });
  }

  await db.registrationVersion.create({
    data: {
      reference,
      companyId,
      revision: (prior?.revision ?? 0) + 1,
      payload: JSON.stringify(fields),
    },
  });
  await db.verificationEvent.create({
    data: {
      reference,
      action: current ? "resubmit" : "submit",
      actorId: applicantId,
    },
  });
  await syncDuplicateCandidates(db, {
    actorCompanyId: companyId,
    fields: candidateFields,
    institutionId,
    matched: candidates,
    reference,
  });

  return true;
};

const representative = async (db: DatabaseClient, actor: Actor) => {
  if (actor.role !== "company_representative") {
    return null;
  }

  const user = await principal(db, actor);

  if (!user) {
    return null;
  }

  const company = await db.company.findFirst({
    where:
      user.institutionId === null
        ? { employerUserId: user.id }
        : { employerUserId: user.id, institutionId: user.institutionId },
  });

  const institutionId = user.institutionId ?? company?.institutionId;

  if (institutionId === undefined) {
    return null;
  }

  return { applicantId: user.id, institutionId, company };
};

const matches = async (
  db: DatabaseClient,
  institutionId: bigint,
  search: string
) =>
  search.trim().length < 2
    ? []
    : await db.company.findMany({
        where: {
          institutionId,
          status: "verified",
          archivedAt: null,
          mergedIntoId: null,
          registeredName: { contains: search.trim(), mode: "insensitive" },
        },
        select: { registeredName: true, address: true },
        take: 20,
      });

const latest = async (
  db: DatabaseClient,
  applicantId: bigint,
  institutionId: bigint
) =>
  await db.verificationRequest.findFirst({
    where: { applicantId, institutionId, kind: "registration" },
    orderBy: { id: "desc" },
    include: {
      events: {
        where: { action: { in: ["revision", "approve", "reject"] } },
        orderBy: { id: "asc" },
        select: { text: true, action: true, createdAt: true },
      },
    },
  });

const versionFor = async (db: DatabaseClient, reference: string) =>
  await db.registrationVersion.findFirst({
    where: { reference },
    orderBy: { revision: "desc" },
  });

export const registrationDesk = (actor: Actor, query = "") =>
  transaction(async (db) => {
    const context = await representative(db, actor);

    if (!context) {
      return null;
    }

    const { applicantId, institutionId, company } = context;
    const request = await latest(db, applicantId, institutionId);
    const version = request ? await versionFor(db, request.reference) : null;

    const desk = await db.registrationDesk.findUnique({
      where: { applicantId },
    });

    const search = query.trim().slice(0, 255);
    const candidates = await matches(db, institutionId, search);

    if (search.length >= 2) {
      await db.registrationDesk.upsert({
        where: { applicantId },
        update: { search },
        create: { applicantId, search },
      });
    }

    const contact = await db.user.findFirst({
      where: { institutionId, role: "admin", status: "active", banned: false },
      select: { email: true },
    });

    const submitted = read(version?.payload);

    return {
      search,
      candidates,
      blocked: desk?.blocked ?? false,
      contact: contact?.email ?? "School OJT office",
      draft: publicFields(read(desk?.draft)),
      savedFiles: files.filter((key) => Boolean(read(desk?.draft)[key])),
      submitted: publicFields(submitted),
      defaults: {
        companyName: company?.registeredName ?? "",
        address: company?.address ?? "",
        industry: company?.industry ?? "",
        contactEmail: company?.contactEmail ?? "",
      },
      request: request
        ? {
            reference: request.reference,
            status: request.status,
            revision: version?.revision,
            history: request.events.map((event) => ({
              ...event,
              text: read(event.text),
            })),
          }
        : null,
    };
  });

const submission = Schema.Struct({
  draft: Schema.optional(Schema.Boolean),
  fields: fieldsSchema,
  declared: Schema.optional(Schema.Boolean),
  search: Schema.optional(Schema.String),
  reference: Schema.optional(Schema.String),
  revision: Schema.optional(Schema.Finite),
});

type Current = Awaited<ReturnType<typeof latest>>;

const newAttempt = (
  current: Current,
  searchText: string,
  fields: Fields,
  search: string | null
) => {
  const query = searchText.trim();

  if (current && !current.completedAt) {
    return null;
  }

  if (
    query.length < 2 ||
    search !== query ||
    !(fields["companyName"] ?? "").toLowerCase().includes(query.toLowerCase())
  ) {
    return null;
  }

  return { reference: `REG-${crypto.randomUUID()}`, revision: 1 };
};

const prepareVersion = async (
  db: DatabaseClient,
  current: Current,
  command: typeof submission.Type,
  fields: Fields,
  search: string | null
) => {
  if (command.declared !== true) {
    return null;
  }

  if (current?.status !== "revision") {
    return newAttempt(current, command.search ?? "", fields, search);
  }

  const { reference } = current;
  const prior = await versionFor(db, reference);

  if (
    !prior ||
    command.reference !== reference ||
    command.revision !== prior.revision
  ) {
    return null;
  }

  const previous = read(prior.payload);
  const feedback = read(current.events.at(-1)?.text);

  for (const key of keys) {
    if ((feedback[key] ?? "") === "") {
      fields[key] = previous[key] ?? "";
    } else if ((fields[key] ?? "") === "" || fields[key] === previous[key]) {
      return null;
    }
  }

  return { reference, revision: prior.revision + 1 };
};

const submitVersion = async (
  db: DatabaseClient,
  actor: Actor,
  context: NonNullable<Awaited<ReturnType<typeof representative>>>,
  current: Current,
  fields: Fields,
  reference: string,
  revision: number
) => {
  const { applicantId, institutionId, company } = context;
  const correcting = current?.status === "revision";

  const {
    companyName = "",
    registrationNumber = "",
    industry = "",
    organizationType = "",
    city = "",
    province = "",
    address = "",
    contactEmail = "",
    contactPhone = "",
  } = fields;

  const data = {
    registeredName: companyName,
    registrationNumber,
    address,
    industry,
    contactEmail,
    contactPhone,
    status: "draft" as const,
  };

  const target =
    company ??
    (await db.company.create({
      data: {
        ...data,
        status: "draft",
        slug: crypto.randomUUID(),
        employerUserId: applicantId,
        institutionId,
        submittedById: applicantId,
        source: "employer_registered",
      },
    }));

  const candidates = await findDuplicateCandidates(db, {
    ...fields,
    excludeCompanyId: target.id,
    institutionId,
  });

  const details = {
    companyName,
    industry,
    organizationType,
    city,
    province,
    duplicates: [...new Set(candidates.map((item) => item.registeredName))],
    missing: missing(fields),
  };

  if (correcting) {
    const now = new Date();

    const next = await transition(
      db,
      current,
      actor,
      { action: "resubmit", reference },
      now
    );

    if (!next) {
      return null;
    }

    const changed = await db.verificationRequest.updateMany({
      where: { id: current.id, version: current.version },
      data: {
        ...details,
        ...next,
        version: { increment: 1 },
        activityAt: next.ownerId === null ? null : now,
        resubmittedAt: now,
        reminded: false,
      },
    });

    if (!changed.count) {
      return null;
    }
  } else {
    await db.verificationRequest.create({
      data: {
        ...details,
        reference,
        applicantId,
        institutionId,
        kind: "registration",
      },
    });
  }

  await db.registrationVersion.create({
    data: {
      reference,
      revision,
      companyId: target.id,
      payload: JSON.stringify({ ...fields, declaration: "Confirmed" }),
    },
  });
  await db.verificationEvent.create({
    data: {
      reference,
      actorId: applicantId,
      action: correcting ? "resubmit" : "submit",
    },
  });
  await syncDuplicateCandidates(db, {
    actorCompanyId: target.id,
    fields,
    institutionId,
    matched: candidates,
    reference,
  });
  await db.registrationDesk.update({
    where: { applicantId },
    data: { draft: null },
  });

  return reference;
};

export const saveRegistration = Effect.fn("registration.save")(
  function* saveRegistration(actor: Actor, input: typeof submission.Type) {
    const command = yield* Schema.decodeEffect(submission)(input);

    if (actor.role !== "company_representative") {
      return null;
    }

    const fields: Fields = {};

    for (const key of keys) {
      const value = command.fields[key]?.trim() ?? "";

      if (value === "") {
        continue;
      }

      if (value.length > (files.includes(key) ? 1_600_000 : 5000)) {
        return null;
      }

      if (files.includes(key) && (yield* preview(value)) === "") {
        return null;
      }

      fields[key] = value;
    }

    return yield* transaction(async (db) => {
      const context = await representative(db, actor);

      if (!context) {
        return null;
      }

      const { applicantId, institutionId, company } = context;

      const desk = await db.registrationDesk.upsert({
        where: { applicantId },
        create: { applicantId },
        update: { applicantId },
      });

      if (
        desk.blocked ||
        (company &&
          !["draft", "rejected", "needs_revision"].includes(company.status))
      ) {
        return null;
      }

      const current = await latest(db, applicantId, institutionId);
      const saved = read(desk.draft);

      for (const key of files) {
        fields[key] ??= saved[key] ?? "";
      }

      if (command.draft === true) {
        await db.registrationDesk.update({
          where: { applicantId },
          data: { draft: JSON.stringify(fields) },
        });

        return "draft";
      }

      const version = await prepareVersion(
        db,
        current,
        command,
        fields,
        desk.search
      );

      if (!version || missing(fields).length || !branches(fields).length) {
        return null;
      }

      return await submitVersion(
        db,
        actor,
        context,
        current,
        fields,
        version.reference,
        version.revision
      );
    });
  }
);

const owned = async (db: DatabaseClient, actor: Actor, reference: string) => {
  if (actor.role !== "auditor") {
    return null;
  }

  const user = await principal(db, actor);

  if (!user || user.institutionId === null) {
    return null;
  }

  const row = await db.verificationRequest.findFirst({
    where: {
      reference,
      kind: { in: ["registration", "proposal"] },
      institutionId: user.institutionId,
      ownerId: user.id,
      completedAt: null,
      status: { in: ["reviewing", "resubmitted"] },
    },
  });

  if (
    !row ||
    !(await transition(
      db,
      row,
      actor,
      { reference, action: "note", text: "review" },
      new Date()
    ))
  ) {
    return null;
  }

  const version = await versionFor(db, reference);

  if (!version) {
    return null;
  }

  return { row, version, fields: read(version.payload) };
};

export const registrationReview = (actor: Actor, reference: string) =>
  transaction(async (db) => {
    const context = await owned(db, actor, reference);

    if (!context) {
      return null;
    }

    const { row, fields, version } = context;

    const events = await db.verificationEvent.findMany({
      where: { reference, action: "revision" },
      orderBy: { id: "asc" },
    });

    return {
      reference,
      revision: version.revision,
      fields: publicFields(fields),
      proposal: row.kind === "proposal",
      reviews: await db.proposalReview.findMany({
        where: { reference },
        select: { revision: true, source: true, notes: true },
        orderBy: { revision: "asc" },
      }),
      missing: [
        ...row.missing,
        ...missing(fields).filter(
          (key) => row.kind !== "proposal" || key in proposalLabels
        ),
      ],
      history: events.map((event) => read(event.text)),
      duplicates: await readDuplicateComparison(db, {
        companyId: version.companyId,
        fields,
        reference,
      }),
    };
  });

export const resolveDuplicate = Effect.fn("verification.resolveDuplicate")(
  function* resolveDuplicate(
    actor: Actor,
    input: typeof resolveDuplicateSchema.Type
  ) {
    const command = yield* Schema.decodeEffect(resolveDuplicateSchema)(input);

    if (actor.role !== "auditor") {
      return false;
    }

    return yield* transaction(async (db) => {
      const context = await owned(db, actor, command.reference);

      if (!context) {
        return false;
      }

      const candidateCompanyId = BigInt(command.candidateCompanyId);

      const duplicate = await db.companyDuplicateReview.findUnique({
        where: {
          reference_candidateCompanyId: {
            candidateCompanyId,
            reference: command.reference,
          },
        },
      });

      if (!duplicate || duplicate.companyId !== context.version.companyId) {
        return false;
      }

      if (duplicate.status === command.status) {
        return true;
      }

      const reason = command.reason?.trim() ?? "";
      const reasonValue = reason.length > 0 ? reason : null;
      const now = new Date();
      const actorId = BigInt(actor.userId);

      await db.companyDuplicateReview.update({
        where: { id: duplicate.id },
        data: {
          reason: reasonValue,
          resolvedAt: now,
          resolvedById: actorId,
          status: command.status,
        },
      });
      await db.auditLog.create({
        data: {
          action:
            command.status === "confirmed"
              ? "company.duplicate.confirm"
              : "company.duplicate.dismiss",
          actorId,
          actorRole: "auditor",
          entityId: context.version.companyId,
          entitySlug: command.reference,
          entityType: "company",
          newValues: {
            candidateCompanyId: String(candidateCompanyId),
            reason: reasonValue,
            status: command.status,
          },
          previousValues: {
            candidateCompanyId: String(candidateCompanyId),
            reasons: [...duplicate.reasons],
            status: duplicate.status,
          },
          reason: reasonValue,
        },
      });

      if (command.status === "confirmed") {
        await db.notification.create({
          data: {
            body: `${command.reference}: Your company submission is marked as a duplicate. The school will review the next step.`,
            notificationType: "company_verification",
            recipientId: context.row.applicantId,
            slug: crypto.randomUUID(),
            subjectId: context.row.id,
            subjectSlug: context.row.reference,
            subjectType: "verification_request",
            title: "Verification request: duplicate marked",
          },
        });
      }

      return true;
    });
  }
);

export const registrationPreview = Effect.fn("registration.preview")(
  function* registrationPreview(
    actor: Actor,
    reference: string,
    revision: number,
    item: string
  ) {
    if (!files.includes(item)) {
      return null;
    }

    const value = yield* transaction(async (db) => {
      const context = await owned(db, actor, reference);

      return context?.version.revision === revision
        ? context.fields[item]
        : null;
    });

    if (value === null || value === undefined) {
      return null;
    }

    const image = yield* preview(value);

    return image === "" ? null : image;
  }
);

export const rejectionCategories = [
  "False documents",
  "Unverifiable business",
  "Invalid authority",
  "School ineligibility",
  "Confirmed duplicate",
  "Suspected fraud",
  "Serious violation",
  "Other",
] as const;

const decision = Schema.Struct({
  reference: Schema.NonEmptyString,
  revision: Schema.Finite,
  confirmed: Schema.Boolean,
  action: Schema.Literals(["approve", "revision", "reject"]),
  feedback: fieldsSchema,
  summary: Schema.optional(Schema.String),
  category: Schema.optional(Schema.String),
  notes: Schema.optional(Schema.String),
  source: Schema.optional(Schema.String),
  evidence: Schema.optional(Schema.String),
});

const approveCompany = async (
  db: DatabaseClient,
  fields: Fields,
  companyId: bigint,
  applicantId: bigint,
  actorId: bigint,
  recordVersion: number,
  email: string,
  now: Date
) => {
  const {
    companyName = "",
    registrationNumber = "",
    address = "",
    industry = "",
    contactEmail = "",
    contactPhone = "",
    fullName = "",
    jobTitle = "",
  } = fields;

  await db.company.update({
    where: { id: companyId, recordVersion },
    data: {
      registeredName: companyName,
      registrationNumber,
      address,
      industry,
      contactEmail,
      contactPhone,
      status: "verified",
      verifiedAt: now,
      verifiedById: actorId,
      recordVersion: { increment: 1 },
    },
  });
  await db.companyBranch.createMany({
    data: branches(fields).map((location) => ({
      companyId,
      address: location,
    })),
  });

  const rep = await db.companyRepresentative.findFirst({
    where: { companyId, userId: applicantId },
  });

  const data = {
    fullName,
    jobTitle,
    email,
    isAuthorizedRepresentative: true,
    status: "active" as const,
  };

  return rep
    ? await db.companyRepresentative.update({ where: { id: rep.id }, data })
    : await db.companyRepresentative.create({
        data: {
          ...data,
          slug: crypto.randomUUID(),
          companyId,
          userId: applicantId,
        },
      });
};

const reviewRecord = Effect.fn("proposal.reviewRecord")(function* reviewRecord(
  input: typeof decision.Type
) {
  const notes = input.notes?.trim() ?? "";
  const source = input.source?.trim() ?? "";
  const image = input.evidence ?? "";
  const evidence = image ? yield* businessPreview(image) : "";

  if ((image && !evidence) || notes.length > 4000 || source.length > 1000) {
    return null;
  }

  return { notes, source, evidence };
});

const proposalStatus = {
  approve: { status: "submitted", companyReviewStatus: "approved" },
  revision: {
    status: "needs_revision",
    companyReviewStatus: "revision_requested",
  },
  reject: { status: "rejected", companyReviewStatus: "rejected" },
} as const;

export const decideRegistration = Effect.fn("registration.decide")(
  function* decideRegistration(actor: Actor, input: typeof decision.Type) {
    const { reference, action, confirmed, revision, feedback, category } =
      yield* Schema.decodeEffect(decision)(input);

    const record = yield* reviewRecord(input);

    if (!record) {
      return false;
    }

    const { notes, source, evidence } = record;
    const summary = input.summary?.trim() ?? "";
    const affected = keys.filter((key) => Boolean(feedback[key]?.trim()));

    if (
      !confirmed ||
      (action === "revision" && !affected.length) ||
      (action === "approve" && affected.length) ||
      (action === "reject" &&
        (!summary || !rejectionCategories.some((value) => value === category)))
    ) {
      return false;
    }

    const blocked =
      action === "reject" &&
      ["False documents", "Suspected fraud", "Serious violation"].includes(
        category ?? ""
      );

    const message = {
      approve: "Company and authority approved. You can recruit.",
      revision: "Correct the returned items and resubmit.",
      reject: blocked
        ? "Contact the school for clearance."
        : "You may start a new registration.",
    }[action];

    const text = JSON.stringify({
      ...Object.fromEntries(
        affected.map((key) => [key, feedback[key]?.trim()])
      ),
      summary,
      category: action === "reject" ? category : "",
      message,
    });

    const applyOutcome = async (
      db: DatabaseClient,
      fields: Fields,
      companyId: bigint,
      applicantId: bigint,
      actorId: bigint,
      company: { recordVersion: number },
      user: { email: string },
      now: Date
    ) => {
      if (action === "approve") {
        await approveCompany(
          db,
          fields,
          companyId,
          applicantId,
          actorId,
          company.recordVersion,
          user.email,
          now
        );
      } else {
        await db.company.update({
          where: { id: companyId, recordVersion: company.recordVersion },
          data: {
            status: action === "revision" ? "needs_revision" : "rejected",
            recordVersion: { increment: 1 },
          },
        });

        if (blocked) {
          await db.registrationDesk.update({
            where: { applicantId },
            data: { blocked: true },
          });
        }
      }
    };

    const notify = async (
      db: DatabaseClient,
      applicantId: bigint,
      requestId: bigint,
      status: string
    ) => {
      await db.notification.create({
        data: {
          slug: crypto.randomUUID(),
          recipientId: applicantId,
          notificationType: "company_verification",
          subjectType: "verification_request",
          subjectId: requestId,
          subjectSlug: reference,
          title: `Company registration: ${status}`,
          body: [
            reference,
            ...Object.entries(registrationLabels)
              .filter(([key]) => affected.includes(key))
              .map(([key, label]) => `${label}: ${feedback[key]}`),
            summary,
            message,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      });
    };

    const invalidProposal = (fields: Fields) =>
      affected.some((key) => !(key in proposalLabels)) ||
      category === "Invalid authority" ||
      (action === "approve" &&
        (!notes ||
          (!source && !evidence) ||
          (fields["business"] ?? "") === ""));

    const completedAt = (now: Date) => (action === "revision" ? null : now);

    const validPackage = (
      proposal: boolean,
      fields: Fields,
      missingItems: string[]
    ) =>
      proposal
        ? !invalidProposal(fields)
        : action !== "approve" || (!missingItems.length && !incomplete(fields));

    const parties = async (
      db: DatabaseClient,
      proposal: boolean,
      companyId: bigint,
      institutionId: bigint,
      applicantId: bigint
    ) => {
      const company = await db.company.findFirst({
        where: {
          id: companyId,
          institutionId,
          ...(proposal
            ? {
                employerUserId: null,
                submittedById: applicantId,
                status: "pending_verification" as const,
                externalPlacementRequests: {
                  some: {
                    slug: reference,
                    studentId: applicantId,
                    status: "submitted" as const,
                    companyReviewStatus: "pending" as const,
                  },
                },
              }
            : {
                employerUserId: applicantId,
                status: {
                  in: [
                    "draft" as const,
                    "needs_revision" as const,
                    "rejected" as const,
                  ],
                },
              }),
          archivedAt: null,
        },
      });

      const user = await db.user.findFirst({
        where: {
          id: applicantId,
          role: proposal ? "student" : "company_representative",
          status: "active",
          banned: false,
        },
      });

      return { company, user };
    };

    const decideHost = async (
      db: DatabaseClient,
      row: { id: bigint; companyName: string; applicantId: bigint },
      company: { address: string; id: bigint; recordVersion: number },
      now: Date,
      actorId: bigint
    ) => {
      const { applicantId } = row;
      const companyId = company.id;

      const items = Object.entries(proposalLabels)
        .filter(([key]) => affected.includes(key))
        .map(([key, label]) => `${label}: ${feedback[key]}`);

      const reason = [...items, summary].filter(Boolean).join("\n");

      const outcome = {
        approve: "Host verified. Adviser review is separate.",
        revision: "Correct these items and resubmit.",
        reject: "Host rejected. Contact the school.",
      }[action];

      await db.proposalReview.create({
        data: {
          reference,
          revision,
          auditorId: actorId,
          notes,
          source,
          evidence,
        },
      });
      await db.externalPlacementRequest.update({
        where: {
          slug: reference,
          studentId: applicantId,
          companyId,
          status: "submitted",
          companyReviewStatus: "pending",
        },
        data: {
          ...proposalStatus[action],
          managerReviewReason: reason || null,
          reviewedByManagerId: actorId,
        },
      });
      await db.company.update({
        where: {
          id: companyId,
          recordVersion: company.recordVersion,
          status: "pending_verification",
          employerUserId: null,
        },
        data: {
          status: (
            {
              approve: "verified",
              revision: "needs_revision",
              reject: "rejected",
            } as const
          )[action],
          recordVersion: { increment: 1 },
          verifiedById: action === "approve" ? actorId : null,
          verifiedAt: action === "approve" ? now : null,
        },
      });

      if (action === "approve") {
        await db.companyBranch.create({
          data: { companyId, address: company.address },
        });
      }

      await db.verificationEvent.create({
        data: {
          reference,
          actorId,
          ownerId: actorId,
          action,
          text: JSON.stringify({ ...read(text), message: outcome }),
        },
      });
      await db.notification.create({
        data: {
          slug: crypto.randomUUID(),
          recipientId: applicantId,
          notificationType: "company_verification",
          subjectType: "verification_request",
          subjectId: row.id,
          subjectSlug: reference,
          title: `External host: ${row.companyName}`,
          body: [outcome, reason].join("\n"),
        },
      });

      return true;
    };

    return yield* transaction(async (db) => {
      const context = await owned(db, actor, reference);

      if (!context || revision !== context.version.revision) {
        return false;
      }

      const { row, version, fields } = context;

      const proposal = row.kind === "proposal";

      if (!validPackage(proposal, fields, row.missing)) {
        return false;
      }

      const now = new Date();

      const next = await transition(
        db,
        row,
        actor,
        { reference, action, text },
        now
      );

      if (!next) {
        return false;
      }

      const { applicantId, institutionId } = row;
      const { companyId } = version;

      const { company, user } = await parties(
        db,
        proposal,
        companyId,
        institutionId,
        applicantId
      );

      if (!company || !user) {
        return false;
      }

      const changed = await db.verificationRequest.updateMany({
        where: { id: row.id, version: row.version },
        data: {
          ...next,
          version: { increment: 1 },
          completedAt: completedAt(now),
          activityAt: null,
          reminded: false,
        },
      });

      if (!changed.count) {
        return false;
      }

      const actorId = BigInt(actor.userId);

      if (proposal) {
        return await decideHost(db, row, company, now, actorId);
      }

      await applyOutcome(
        db,
        fields,
        companyId,
        applicantId,
        actorId,
        company,
        user,
        now
      );

      await db.verificationEvent.create({
        data: { reference, actorId, ownerId: actorId, action, text },
      });
      await notify(db, applicantId, row.id, next.status);

      return true;
    });
  }
);
