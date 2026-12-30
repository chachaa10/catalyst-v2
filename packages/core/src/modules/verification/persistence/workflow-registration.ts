import type { AuditInput } from "@core/modules/audit/audit.public";
import {
  findDuplicateCandidates,
  readDuplicateComparison,
  syncDuplicateCandidates,
} from "@core/modules/verification/application/duplicates";
import { attachEvidenceForNewCompany } from "@core/modules/verification/application/evidence";
import { jpegRendition } from "@core/modules/verification/application/image-preview";
import type {
  RegistrationDecisionInput,
  RegistrationSubmissionInput,
  VerificationNoticeEvent,
  WorkflowResult,
} from "@core/modules/verification/application/ports/verification-workflow-repository";
import {
  proposalLabels,
  registrationFieldKeys as keys,
  registrationLabels,
  rejectionCategories,
} from "@core/modules/verification/application/registration-labels";
import {
  isVerificationError,
  verificationDatabaseError,
} from "@core/modules/verification/application/verification-errors";
import { registrationSubmissionSchema } from "@core/modules/verification/verification.contract";
import type { Actor } from "@core/shared/actor";
import type { DatabaseClient } from "@catalyst-v2/db";
import { and } from "@prisma/orm-postgres/orm-client";
import type { ResultType } from "@prisma/orm-postgres/components/runtime";
import { Effect, Option, Schema } from "effect";

import { principal, transaction, transition } from "./workflow-support";

export {
  proposalLabels,
  registrationFieldKeys,
  registrationLabels,
  rejectionCategories,
} from "@core/modules/verification/application/registration-labels";

const lockVerificationSubmissions = async (
  db: DatabaseClient,
  institutionId: bigint
) => {
  const key = String(institutionId);

  await db.execute(
    db.raw.sql`SELECT pg_advisory_xact_lock(hashtext('verification-submissions'), hashtext(${key}))`
      .affectedCount()
      .build()
  );
};

const locationParts = (address: string) => {
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  const province = parts.length >= 2 ? (parts.at(-2) ?? "") : "";
  const city = parts.at(-1) ?? "";

  return { city, province };
};

const contactOf = async (db: DatabaseClient, userId: bigint) => {
  const user = await db.orm.public.User.select("email", "id", "role")
    .where({ id: userId })
    .first();

  return user === null
    ? null
    : { email: user.email, id: String(user.id), role: user.role };
};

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

export const businessPreview = (value: string) =>
  value.length > 1_600_000 ? Effect.succeed("") : jpegRendition(value);

const correctedBusiness = (business: string, previous: Fields) =>
  business || (previous["business"] ?? "");

export const proposalHistory = (actor: Actor, reference: string) =>
  transaction(async (db: DatabaseClient) => {
    if (actor.role !== "student") {
      return [];
    }

    const student = await principal(db, actor);

    if (!student || student.institutionId === null) {
      return [];
    }

    const events = await db.orm.public.VerificationEvent
      .where({ reference })
      .where((e) =>
        and(
          e.request.some({
            kind: "proposal",
            applicantId: student.id,
            institutionId: student.institutionId,
          }),
          e.action.in([
            "submit",
            "revision",
            "resubmit",
            "approve",
            "reject",
            "withdraw",
          ])
        )
      )
      .orderBy((e) => e.id.asc())
      .all();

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
  const result = await db.orm.public.VerificationRequest
    .where({ reference, kind: "proposal", applicantId, completedAt: null })
    .updateAndCount((x, { fns }) => ({
      version: fns.raw`${x.version} + 1`.returns('pg/int4@1'),
      completedAt: new Date(),
      status: "withdrawn",
      activityAt: null,
    }));

  if (result > 0) {
    await db.orm.public.VerificationEvent.create({
      reference,
      action: "withdraw",
      actorId: applicantId,
    });
  }
};

const proposalApplicant = async (db: DatabaseClient, actor: Actor) => {
  if (actor.role !== "student") {
    return null;
  }

  const student = await principal(db, actor);

  if (student === null || student.institutionId === null) {
    return null;
  }

  const desk = await db.orm.public.RegistrationDesk
    .where({ applicantId: student.id })
    .first();

  if (desk?.blocked === true) {
    return null;
  }

  return { applicantId: student.id, institutionId: student.institutionId };
};

const lockProposalCompany = async (
  db: DatabaseClient,
  applicantId: bigint,
  institutionId: bigint,
  companyId: bigint,
  reference: string
) => {
  const company = await db.orm.public.Company
    .where({
      archivedAt: null,
      employerUserId: null,
      id: companyId,
      institutionId,
      source: "student_submitted",
      status: "pending_verification",
      submittedById: applicantId,
    })
    .where((c) =>
      c.externalPlacementRequests.some({
        companyReviewStatus: "pending",
        slug: reference,
        status: "submitted",
        studentId: applicantId,
      })
    )
    .first();

  if (!company) {
    return null;
  }

  await db.orm.public.Company.where({ id: company.id }).forUpdate().first();

  return await db.orm.public.Company
    .where({
      archivedAt: null,
      id: company.id,
      status: "pending_verification",
    })
    .first();
};

const proposalFieldsFor = (
  company: {
    address: string;
    contactEmail: string;
    contactPhone: string;
    industry: string;
    registeredName: string;
  },
  business: string,
  previous: Fields,
  returned: Fields
) => {
  const fields = {
    address: company.address,
    business: correctedBusiness(business, previous),
    companyName: company.registeredName,
    contactEmail: company.contactEmail,
    contactPhone: company.contactPhone,
    industry: company.industry,
  };

  if (!fields.business) {
    return null;
  }

  const unchanged = Object.entries(fields).some(
    ([key, value]) => Boolean(returned[key]) && previous[key] === value
  );

  return unchanged ? null : fields;
};

const proposalRequestFor = async (
  db: DatabaseClient,
  current: PlainRequest | null,
  actor: Actor,
  reference: string,
  applicantId: bigint,
  institutionId: bigint,
  details: VerificationDetails,
  now: Date
) => {
  if (!current) {
    await db.orm.public.VerificationRequest.create({
      ...details,
      applicantId,
      institutionId,
      kind: "proposal",
      reference,
    });

    const noticeEvents: VerificationNoticeEvent[] = [];
    const nextOwner: bigint | null = null;

    return {
      noticeEvents,
      ok: true as const,
      nextOwner,
      nextStatus: "submitted",
    };
  }

  const next = await transition(
    db,
    current,
    actor,
    { action: "resubmit", reference },
    now
  );

  if (!next) {
    return { ok: false as const };
  }

  await db.orm.public.VerificationRequest
    .where({ reference, version: current.version })
    .updateFirst((x, { fns }) => ({
      ...details,
      ...next,
      activityAt: next.ownerId === null ? null : now,
      reminded: false,
      resubmittedAt: now,
      version: fns.raw`${x.version} + 1`.returns('pg/int4@1'),
    }));

  const noticeEvents: VerificationNoticeEvent[] = [];

  if (next.ownerId !== null) {
    const recipient = await contactOf(db, next.ownerId);

    if (recipient !== null) {
      noticeEvents.push({
        body: reference,
        recipient,
        relatedId: reference,
        relatedType: "verification_request",
        title: "Verification request: resubmit",
      });
    }
  }

  return {
    noticeEvents,
    ok: true as const,
    nextOwner: next.ownerId,
    nextStatus: next.status,
  };
};

interface VerificationDetails {
  city: string;
  companyName: string;
  duplicates: string[];
  industry: string;
  missing: string[];
  organizationType: string;
  province: string;
}

const verificationRequests = (db: DatabaseClient) =>
  db.orm.public.VerificationRequest;

type PlainRequest = ResultType<ReturnType<typeof verificationRequests>>;

const proposalAudit = (input: {
  actor: Actor;
  applicantId: bigint;
  companyId: bigint;
  current: { ownerId: bigint | null; status: string } | null;
  nextOwner: bigint | null;
  nextStatus: string;
}) =>
  ({
    action: input.current
      ? "verification.proposal.resubmit"
      : "verification.proposal.submit",
    actorId: String(input.applicantId),
    actorRole: input.actor.role,
    metadata: {
      companyId: String(input.companyId),
      ownerId: input.nextOwner === null ? null : String(input.nextOwner),
      status: input.nextStatus,
    },
    outcome: "done",
    previousValues: input.current
      ? {
          ownerId:
            input.current.ownerId === null
              ? null
              : String(input.current.ownerId),
          status: input.current.status,
        }
      : {},
    reason: null,
    targetId: String(input.companyId),
    targetType: "company",
  }) satisfies AuditInput;

const proposalPrepared = async (
  db: DatabaseClient,
  company: {
    address: string;
    contactEmail: string;
    contactPhone: string;
    industry: string;
    registeredName: string;
    registrationNumber: string | null;
  },
  institutionId: bigint,
  companyId: bigint,
  reference: string,
  business: string
) => {
  const prior = await versionFor(db, reference);

  const current = await db.orm.public.VerificationRequest
    .where({ reference })
    .first();

  const previous = read(prior?.payload);

  const feedback = await db.orm.public.VerificationEvent
    .where({ action: "revision", reference })
    .orderBy((e) => e.id.desc())
    .first();

  const returned = read(feedback?.text);
  const fields = proposalFieldsFor(company, business, previous, returned);

  if (fields === null) {
    return null;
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

  if (
    current &&
    (current.kind !== "proposal" ||
      current.institutionId !== institutionId ||
      prior?.companyId !== companyId)
  ) {
    return null;
  }

  const location = locationParts(fields.address);

  const details = {
    city: location.city,
    companyName: fields.companyName,
    duplicates: [...new Set(candidates.map((c) => c.registeredName))],
    industry: fields.industry,
    missing: [],
    organizationType: "Not provided",
    province: location.province,
  };

  return { candidateFields, candidates, current, details, fields, prior };
};

export const enqueueProposalWorkflow = async (
  db: DatabaseClient,
  actor: Actor,
  reference: string,
  companyId: bigint,
  business: string,
  now: Date
) => {
  const empty = { auditEvents: [], noticeEvents: [], value: false } as const;
  const applicant = await proposalApplicant(db, actor);

  if (applicant === null) {
    return empty;
  }

  const { applicantId, institutionId } = applicant;

  await lockVerificationSubmissions(db, institutionId);

  const company = await lockProposalCompany(
    db,
    applicantId,
    institutionId,
    companyId,
    reference
  );

  if (company === null) {
    return empty;
  }

  const prepared = await proposalPrepared(
    db,
    company,
    institutionId,
    companyId,
    reference,
    business
  );

  if (prepared === null) {
    return empty;
  }

  const { candidateFields, candidates, current, details, fields, prior } =
    prepared;

  const requestResult = await proposalRequestFor(
    db,
    current,
    actor,
    reference,
    applicantId,
    institutionId,
    details,
    now
  );

  if (!requestResult.ok) {
    return empty;
  }

  await db.orm.public.RegistrationVersion.create({
    companyId,
    payload: JSON.stringify(fields),
    reference,
    revision: (prior?.revision ?? 0) + 1,
  });
  await db.orm.public.VerificationEvent.create({
    action: current ? "resubmit" : "submit",
    actorId: applicantId,
    newValues: {
      business: Boolean(fields.business),
      ownerId:
        requestResult.nextOwner === null
          ? null
          : String(requestResult.nextOwner),
      status: requestResult.nextStatus,
    },
    previousValues: {
      ownerId:
        current?.ownerId === null || current === null
          ? null
          : String(current.ownerId),
      status: current?.status ?? null,
    },
    reference,
  });
  await syncDuplicateCandidates(db, {
    actorCompanyId: companyId,
    fields: candidateFields,
    institutionId,
    matched: candidates,
    reference,
  });

  return {
    auditEvents: [
      proposalAudit({
        actor,
        applicantId,
        companyId,
        current,
        nextOwner: requestResult.nextOwner,
        nextStatus: requestResult.nextStatus,
      }),
    ],
    noticeEvents: requestResult.noticeEvents,
    value: true,
  };
};

export const enqueueProposal = async (
  db: DatabaseClient,
  actor: Actor,
  reference: string,
  companyId: bigint,
  business: string
) => {
  const result = await enqueueProposalWorkflow(
    db,
    actor,
    reference,
    companyId,
    business,
    new Date()
  );

  return result.value;
};

const representative = async (db: DatabaseClient, actor: Actor) => {
  if (actor.role !== "company_representative") {
    return null;
  }

  const user = await principal(db, actor);

  if (!user) {
    return null;
  }

  const company = await db.orm.public.Company
    .where({ employerUserId: user.id })
    .with((q) =>
      user.institutionId === null
        ? q
        : q.where({ institutionId: user.institutionId })
    )
    .first();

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
    : await db.orm.public.Company.select("registeredName", "address")
        .where({
          institutionId,
          status: "verified",
          archivedAt: null,
          mergedIntoId: null,
        })
        .where((c) => c.registeredName.ilike(`%${search.trim()}%`))
        .limit(20)
        .all();

const latest = async (
  db: DatabaseClient,
  applicantId: bigint,
  institutionId: bigint
) =>
  await db.orm.public.VerificationRequest
    .where({ applicantId, institutionId, kind: "registration" })
    .include("events", (e) =>
      e.select("text", "action", "createdAt")
        .where((e) => e.action.in(["revision", "approve", "reject"]))
        .orderBy((e) => e.id.asc())
    )
    .orderBy((r) => r.id.desc())
    .first();

const versionFor = async (db: DatabaseClient, reference: string) =>
  await db.orm.public.RegistrationVersion
    .where({ reference })
    .orderBy((v) => v.revision.desc())
    .first();

export const registrationDesk = (actor: Actor, query = "") =>
  transaction(async (db: DatabaseClient) => {
    const context = await representative(db, actor);

    if (!context) {
      return null;
    }

    const { applicantId, institutionId, company } = context;
    const request = await latest(db, applicantId, institutionId);
    const version = request ? await versionFor(db, request.reference) : null;

    const desk = await db.orm.public.RegistrationDesk
      .where({ applicantId })
      .first();

    const search = query.trim().slice(0, 255);
    const candidates = await matches(db, institutionId, search);

    if (search.length >= 2) {
      await db.orm.public.RegistrationDesk.upsert({
        create: { applicantId, search },
        update: { search },
        conflictOn: ["applicantId"],
      });
    }

    const contact = await db.orm.public.User.select("email")
      .where({
        institutionId,
        role: "admin",
        status: "active",
        banned: false,
      })
      .first();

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
  command: RegistrationSubmissionInput,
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

type RepresentativeContext = NonNullable<
  Awaited<ReturnType<typeof representative>>
>;

const versionCompany = async (
  db: DatabaseClient,
  context: RepresentativeContext,
  fields: Fields
) => {
  const { applicantId, institutionId, company } = context;

  const {
    companyName = "",
    registrationNumber = "",
    industry = "",
    address = "",
    contactEmail = "",
    contactPhone = "",
  } = fields;

  if (company === null) {
    return await db.orm.public.Company.create({
      address,
      contactEmail,
      contactPhone,
      employerUserId: applicantId,
      industry,
      institutionId,
      registeredName: companyName,
      registrationNumber,
      slug: crypto.randomUUID(),
      source: "employer_registered",
      status: "pending_verification",
      submittedById: applicantId,
    });
  }

  await db.orm.public.Company.where({ id: company.id }).forUpdate().first();

  const updatedCompany = await db.orm.public.Company
    .where({ archivedAt: null, id: company.id })
    .where((c) => c.status.neq("archived"))
    .updateAndCount((x, { fns }) => ({
      recordVersion: fns.raw`${x.recordVersion} + 1`.returns('pg/int4@1'),
      status: "pending_verification",
    }));

  return updatedCompany === 1 ? company : null;
};

const versionRequestFor = async (
  db: DatabaseClient,
  correcting: boolean,
  current: PlainRequest | null,
  actor: Actor,
  reference: string,
  applicantId: bigint,
  institutionId: bigint,
  details: VerificationDetails,
  now: Date
) => {
  if (!correcting) {
    await db.orm.public.VerificationRequest.create({
      ...details,
      applicantId,
      institutionId,
      kind: "registration",
      reference,
    });

    const noticeEvents: VerificationNoticeEvent[] = [];
    const nextOwner: bigint | null = null;

    return {
      noticeEvents,
      nextOwner,
      nextStatus: "submitted",
      ok: true as const,
    };
  }

  if (current === null) {
    return { ok: false as const };
  }

  const next = await transition(
    db,
    current,
    actor,
    { action: "resubmit", reference },
    now
  );

  if (!next) {
    return { ok: false as const };
  }

  const changed = await db.orm.public.VerificationRequest
    .where({ id: current.id, version: current.version })
    .updateAndCount((x, { fns }) => ({
      ...details,
      ...next,
      activityAt: next.ownerId === null ? null : now,
      reminded: false,
      resubmittedAt: now,
      version: fns.raw`${x.version} + 1`.returns('pg/int4@1'),
    }));

  if (changed === 0) {
    return { ok: false as const };
  }

  const noticeEvents: VerificationNoticeEvent[] = [];

  if (next.ownerId !== null) {
    const recipient = await contactOf(db, next.ownerId);

    if (recipient !== null) {
      noticeEvents.push({
        body: reference,
        recipient,
        relatedId: reference,
        relatedType: "verification_request",
        title: "Verification request: resubmit",
      });
    }
  }

  return {
    noticeEvents,
    nextOwner: next.ownerId,
    nextStatus: next.status,
    ok: true as const,
  };
};

const versionSubmitAudit = (input: {
  actor: Actor;
  applicantId: bigint;
  companyId: bigint;
  correcting: boolean;
  current: { ownerId: bigint | null; status: string } | null;
  nextOwner: bigint | null;
  nextStatus: string;
  reference: string;
}) =>
  ({
    action: input.correcting
      ? "verification.registration.resubmit"
      : "verification.registration.submit",
    actorId: String(input.applicantId),
    actorRole: input.actor.role,
    metadata: {
      companyId: String(input.companyId),
      ownerId: input.nextOwner === null ? null : String(input.nextOwner),
      reference: input.reference,
      status: input.nextStatus,
    },
    outcome: "done",
    previousValues: input.correcting
      ? {
          ownerId:
            input.current?.ownerId === null || input.current === null
              ? null
              : String(input.current.ownerId),
          status: input.current?.status ?? null,
        }
      : {},
    reason: null,
    targetId: String(input.companyId),
    targetType: "company",
  }) satisfies AuditInput;

const submitVersion = async (
  db: DatabaseClient,
  actor: Actor,
  context: RepresentativeContext,
  current: Current,
  fields: Fields,
  reference: string,
  revision: number,
  now: Date
) => {
  const { applicantId, institutionId } = context;
  const correcting = current?.status === "revision";
  const target = await versionCompany(db, context, fields);

  if (target === null) {
    return null;
  }

  const {
    companyName = "",
    organizationType = "",
    city = "",
    province = "",
    industry = "",
  } = fields;

  const candidates = await findDuplicateCandidates(db, {
    ...fields,
    excludeCompanyId: target.id,
    institutionId,
  });

  const details = {
    city,
    companyName,
    duplicates: [...new Set(candidates.map((item) => item.registeredName))],
    industry,
    missing: missing(fields),
    organizationType,
    province,
  };

  const requestResult = await versionRequestFor(
    db,

    correcting,
    current,
    actor,
    reference,
    applicantId,
    institutionId,
    details,
    now
  );

  if (!requestResult.ok) {
    return null;
  }

  await db.orm.public.RegistrationVersion.create({
    companyId: target.id,
    payload: JSON.stringify({ ...fields, declaration: "Confirmed" }),
    reference,
    revision,
  });
  await db.orm.public.VerificationEvent.create({
    action: correcting ? "resubmit" : "submit",
    actorId: applicantId,
    newValues: {
      ownerId:
        requestResult.nextOwner === null
          ? null
          : String(requestResult.nextOwner),
      status: requestResult.nextStatus,
    },
    previousValues: correcting
      ? {
          ownerId:
            current?.ownerId === null || current === null
              ? null
              : String(current.ownerId),
          status: current?.status ?? null,
        }
      : {},
    reference,
  });
  await syncDuplicateCandidates(db, {
    actorCompanyId: target.id,
    fields,
    institutionId,
    matched: candidates,
    reference,
  });
  await db.orm.public.RegistrationDesk
    .where({ applicantId })
    .updateFirst({ draft: null });

  return {
    auditEvents: [
      versionSubmitAudit({
        actor,
        applicantId,
        companyId: target.id,
        correcting,
        current,
        nextOwner: requestResult.nextOwner,
        nextStatus: requestResult.nextStatus,
        reference,
      }),
    ],
    noticeEvents: requestResult.noticeEvents,
    value: reference,
  };
};

const parseRegistrationFields = (raw: Fields) =>
  Effect.gen(function* parseRegistrationFieldsWorkflow() {
    const fields: Fields = {};

    for (const key of keys) {
      const value = raw[key]?.trim() ?? "";

      if (value === "") {
        continue;
      }

      if (value.length > (files.includes(key) ? 1_600_000 : 5000)) {
        return null;
      }

      if (files.includes(key) && (yield* jpegRendition(value)) === "") {
        return null;
      }

      fields[key] = value;
    }

    return fields;
  });

const saveRegistrationRecord = async (
  db: DatabaseClient,
  actor: Actor,
  command: RegistrationSubmissionInput,
  fields: Fields,
  now: Date
) => {
  const empty = { auditEvents: [], noticeEvents: [], value: null } as const;
  const context = await representative(db, actor);

  if (!context) {
    return empty;
  }

  const { applicantId, institutionId, company } = context;

  const desk = await db.orm.public.RegistrationDesk.upsert({
    create: { applicantId },
    update: { applicantId },
    conflictOn: ["applicantId"],
  });

  const allowedCompany =
    company === null ||
    ["draft", "needs_revision", "pending_verification", "rejected"].includes(
      company.status
    );

  if (desk.blocked || !allowedCompany) {
    return empty;
  }

  await lockVerificationSubmissions(db, institutionId);

  const current = await latest(db, applicantId, institutionId);
  const saved = read(desk.draft);

  for (const key of files) {
    fields[key] ??= saved[key] ?? "";
  }

  if (command.draft === true) {
    await db.orm.public.RegistrationDesk
      .where({ applicantId })
      .updateFirst({ draft: JSON.stringify(fields) });

    return { auditEvents: [], noticeEvents: [], value: "draft" };
  }

  const version = await prepareVersion(
    db,
    current,
    command,
    fields,
    desk.search
  );

  if (!version || missing(fields).length || !branches(fields).length) {
    return empty;
  }

  return (
    (await submitVersion(
      db,
      actor,
      context,
      current,
      fields,
      version.reference,
      version.revision,
      now
    )) ?? empty
  );
};

export const saveRegistration = (
  actor: Actor,
  input: RegistrationSubmissionInput,
  now = new Date()
) =>
  Effect.gen(function* saveRegistrationWorkflow() {
    const command = yield* Schema.decodeEffect(registrationSubmissionSchema)(
      input
    );

    const empty = { auditEvents: [], noticeEvents: [], value: null } as const;

    if (actor.role !== "company_representative") {
      return empty;
    }

    const parsed = yield* parseRegistrationFields(command.fields);

    if (parsed === null) {
      return empty;
    }

    const fields = parsed;

    return yield* transaction(
      async (db) =>
        await saveRegistrationRecord(db, actor, command, fields, now)
    );
  });

const owned = async (db: DatabaseClient, actor: Actor, reference: string) => {
  if (actor.role !== "auditor") {
    return null;
  }

  const user = await principal(db, actor);

  if (!user || user.institutionId === null) {
    return null;
  }

  const row = await db.orm.public.VerificationRequest
    .where({
      reference,
      institutionId: user.institutionId,
      ownerId: user.id,
      completedAt: null,
    })
    .where((r) =>
      and(
        r.kind.in(["registration", "proposal"]),
        r.status.in(["reviewing", "resubmitted"])
      )
    )
    .first();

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
  transaction(async (db: DatabaseClient) => {
    const context = await owned(db, actor, reference);

    if (!context) {
      return null;
    }

    const { row, fields, version } = context;

    const events = await db.orm.public.VerificationEvent
      .where({ reference, action: "revision" })
      .orderBy((e) => e.id.asc())
      .all();

    return {
      reference,
      revision: version.revision,
      fields: publicFields(fields),
      proposal: row.kind === "proposal",
      reviews: await db.orm.public.ProposalReview.select(
        "revision",
        "source",
        "notes"
      )
        .where({ reference })
        .orderBy((r) => r.revision.asc())
        .all(),
      missing: [
        ...(row.missing?.filter((key): key is string => key !== null) ?? []),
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

const resolveDuplicateContext = async (
  db: DatabaseClient,
  actor: Actor,
  input: { candidateCompanyId: string; reference: string }
) => {
  if (actor.role !== "auditor") {
    return null;
  }

  const context = await owned(db, actor, input.reference);

  if (!context) {
    return null;
  }

  const candidateCompanyId = BigInt(input.candidateCompanyId);

  const duplicate = await db.orm.public.CompanyDuplicateReview
    .where({ candidateCompanyId, reference: input.reference })
    .first();

  if (!duplicate || duplicate.companyId !== context.version.companyId) {
    return null;
  }

  return { candidateCompanyId, context, duplicate };
};

const duplicateAuditAction = (status: string) =>
  status === "confirmed"
    ? "company.duplicate.confirm"
    : "company.duplicate.dismiss";

const duplicateNotices = (
  input: { reference: string },
  context: { row: { kind: string; reference: string } },
  recipient: { email: string; id: string; role: string } | null
) => {
  if (recipient === null) {
    const emptyEvents: VerificationNoticeEvent[] = [];

    return emptyEvents;
  }

  const events: VerificationNoticeEvent[] = [
    {
      body: `${input.reference}: Your company submission is marked as a duplicate. The school will review the next step.`,
      external: context.row.kind === "proposal",
      recipient,
      relatedId: context.row.reference,
      relatedType: "verification_request",
      title: "Verification request: duplicate marked",
    },
  ];

  return events;
};

export const resolveDuplicate = (input: {
  actor: Actor;
  candidateCompanyId: string;
  now: Date;
  reason?: string | undefined;
  reference: string;
  status: "confirmed" | "dismissed";
}) =>
  transaction(async (db: DatabaseClient) => {
    const { actor } = input;

    const empty = {
      auditEvents: [],
      noticeEvents: [],
      value: false,
    } satisfies WorkflowResult<boolean>;

    if (actor.role !== "auditor") {
      return empty;
    }

    const resolved = await resolveDuplicateContext(db, actor, input);

    if (resolved === null) {
      return empty;
    }

    const { candidateCompanyId, context, duplicate } = resolved;

    if (duplicate.status === input.status) {
      return { auditEvents: [], noticeEvents: [], value: true };
    }

    const reason = input.reason?.trim() ?? "";
    const reasonValue = reason.length > 0 ? reason : null;
    const actorId = BigInt(actor.userId);

    await db.orm.public.CompanyDuplicateReview
      .where({ id: duplicate.id })
      .updateFirst({
        reason: reasonValue,
        resolvedAt: input.now,
        resolvedById: actorId,
        status: input.status,
      });

    const notificationRecipient =
      input.status === "confirmed"
        ? await contactOf(db, context.row.applicantId)
        : null;

    const auditEvents: AuditInput[] = [
      {
        action: duplicateAuditAction(input.status),
        actorId: String(actorId),
        actorRole: "auditor",
        metadata: {
          candidateCompanyId: String(candidateCompanyId),
          companyId: String(context.version.companyId),
          reason: reasonValue,
          status: input.status,
        },
        outcome: "done",
        previousValues: {
          candidateCompanyId: String(candidateCompanyId),
          reasons:
            duplicate.reasons?.filter(
              (reason): reason is string => reason !== null
            ) ?? [],
          status: duplicate.status,
        },
        reason: reasonValue,
        targetId: input.reference,
        targetType: "company",
      },
    ];

    return {
      auditEvents,
      noticeEvents: duplicateNotices(input, context, notificationRecipient),
      value: true,
    };
  });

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

    const value = yield* transaction(async (db: DatabaseClient) => {
      const context = await owned(db, actor, reference);

      return context?.version.revision === revision
        ? context.fields[item]
        : null;
    });

    if (value === null || value === undefined) {
      return null;
    }

    const image = yield* jpegRendition(value);

    return image === "" ? null : image;
  }
);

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

  await db.orm.public.Company.where({ id: companyId, recordVersion })
    .updateFirst((x, { fns }) => ({
      registeredName: companyName,
      registrationNumber,
      address,
      industry,
      contactEmail,
      contactPhone,
      status: "verified",
      verifiedAt: now,
      verifiedById: actorId,
      recordVersion: fns.raw`${x.recordVersion} + 1`.returns('pg/int4@1'),
    }));
  await db.orm.public.CompanyBranch.createAndCount(
    branches(fields).map((location) => ({
      companyId,
      address: location,
    }))
  );

  const rep = await db.orm.public.CompanyRepresentative
    .where({ companyId, userId: applicantId })
    .first();

  const data = {
    fullName,
    jobTitle,
    email,
    isAuthorizedRepresentative: true,
    status: "active" as const,
  };

  return rep
    ? await db.orm.public.CompanyRepresentative
        .where({ id: rep.id })
        .updateFirst(data)
    : await db.orm.public.CompanyRepresentative.create({
        ...data,
        slug: crypto.randomUUID(),
        companyId,
        userId: applicantId,
      });
};

const reviewRecord = Effect.fn("proposal.reviewRecord")(function* reviewRecord(
  input: RegistrationDecisionInput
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

type DecisionRow = NonNullable<Awaited<ReturnType<typeof owned>>>["row"];

const decisionBlocked = (action: string, category: string | undefined) =>
  action === "reject" &&
  ["False documents", "Suspected fraud", "Serious violation"].includes(
    category ?? ""
  );

const decisionMessage = (action: string, blocked: boolean) => {
  if (action === "approve") {
    return "Company and authority approved. You can recruit.";
  }

  if (action === "reject") {
    return blocked
      ? "Contact the school for clearance."
      : "You may start a new registration.";
  }

  return "Correct the returned items and resubmit.";
};

const decisionText = (
  action: string,
  affected: readonly string[],
  feedback: Record<string, string>,
  category: string | undefined,
  message: string,
  summary: string
) =>
  JSON.stringify({
    ...Object.fromEntries(affected.map((key) => [key, feedback[key]?.trim()])),
    category: action === "reject" ? category : "",
    message,
    summary,
  });

const proposalPackageInvalid = (
  action: string,
  category: string | undefined,
  fields: Fields,
  affected: readonly string[],
  notes: string,
  source: string,
  evidence: string
) =>
  affected.some((key) => !(key in proposalLabels)) ||
  category === "Invalid authority" ||
  (action === "approve" &&
    (!notes || (!source && !evidence) || fields["business"] === ""));

const decisionPackageValid = (
  input: {
    action: string;
    affected: readonly string[];
    category: string | undefined;
    evidence: string;
    notes: string;
    source: string;
  },
  proposal: boolean,
  fields: Fields,
  missingItems: readonly string[]
) => {
  if (proposal) {
    return !proposalPackageInvalid(
      input.action,
      input.category,
      fields,
      input.affected,
      input.notes,
      input.source,
      input.evidence
    );
  }

  return (
    input.action !== "approve" ||
    (missingItems.length === 0 && !incomplete(fields))
  );
};

const decisionTargets = async (
  db: DatabaseClient,
  input: {
    applicantId: bigint;
    companyId: bigint;
    institutionId: bigint;
    proposal: boolean;
    reference: string;
  }
) => {
  const company = await db.orm.public.Company
    .where({ archivedAt: null })
    .with((q) =>
      input.proposal
        ? q
            .where({
              employerUserId: null,
              id: input.companyId,
              institutionId: input.institutionId,
              status: "pending_verification",
              submittedById: input.applicantId,
            })
            .where((c) =>
              c.externalPlacementRequests.some({
                companyReviewStatus: "pending",
                slug: input.reference,
                status: "submitted",
                studentId: input.applicantId,
              })
            )
        : q
            .where({
              employerUserId: input.applicantId,
              id: input.companyId,
              institutionId: input.institutionId,
            })
            .where((c) =>
              c.status.in([
                "draft",
                "needs_revision",
                "pending_verification",
                "rejected",
              ])
            )
    )
    .first();

  const user = await db.orm.public.User
    .where({
      banned: false,
      id: input.applicantId,
      role: input.proposal ? "student" : "company_representative",
      status: "active",
    })
    .first();

  return company === null || user === null ? null : { company, user };
};

const decisionNote = async (
  db: DatabaseClient,
  input: {
    actor: Actor;
    actorId: bigint;
    companyId: bigint;
    notes: string;
    proposal: boolean;
    reference: string;
  },
  auditEvents: AuditInput[]
) => {
  if (input.notes.length === 0 || input.proposal) {
    return;
  }

  await db.orm.public.VerificationEvent.create({
    action: "note",
    actorId: input.actorId,
    newValues: { internal: true, note: input.notes },
    previousValues: {},
    reference: input.reference,
    text: input.notes,
  });
  auditEvents.push({
    action: "verification.registration.note",
    actorId: String(input.actorId),
    actorRole: input.actor.role,
    metadata: { reference: input.reference, note: input.notes },
    outcome: "done",
    previousValues: {},
    reason: input.notes,
    targetId: String(input.companyId),
    targetType: "company",
  });
};

interface ProposalDecisionInput {
  action: "approve" | "revision" | "reject";
  actorId: bigint;
  applicantId: bigint;
  blocked: boolean;
  company: { address: string; recordVersion: number };
  companyId: bigint;
  evidence: string;
  institutionId: bigint;
  notes: string;
  now: Date;
  proposalText: string;
  reason: string;
  recipient: { email: string; id: string; role: string };
  reference: string;
  revision: number;
  row: DecisionRow;
  source: string;
}

const proposalCompanyStatus = {
  approve: "verified",
  reject: "rejected",
  revision: "needs_revision",
} as const;

const applyProposalDecision = async (
  db: DatabaseClient,
  input: ProposalDecisionInput,
  noticeEvents: VerificationNoticeEvent[]
) => {
  const { action, companyId, applicantId, actorId, row } = input;
  const status = proposalStatus[action];

  const outcome = {
    approve: "Host verified. Adviser review is separate.",
    reject: "Host rejected. Contact the school.",
    revision: "Correct these items and resubmit.",
  }[action];

  await db.orm.public.ProposalReview.create({
    auditorId: actorId,
    evidence: input.evidence,
    notes: input.notes,
    reference: input.reference,
    revision: input.revision,
    source: input.source,
  });
  await db.orm.public.ExternalPlacementRequest
    .where({
      companyId,
      companyReviewStatus: "pending",
      slug: input.reference,
      status: "submitted",
      studentId: applicantId,
    })
    .updateFirst({
      ...status,
      managerReviewReason: input.reason.length > 0 ? input.reason : null,
      reviewedByManagerId: actorId,
    });
  await db.orm.public.Company
    .where({
      employerUserId: null,
      id: companyId,
      recordVersion: input.company.recordVersion,
      status: "pending_verification",
    })
    .updateFirst((x, { fns }) => ({
      recordVersion: fns.raw`${x.recordVersion} + 1`.returns('pg/int4@1'),
      status: proposalCompanyStatus[action],
      verifiedAt: action === "approve" ? input.now : null,
      verifiedById: action === "approve" ? actorId : null,
    }));

  if (action === "approve") {
    await db.orm.public.CompanyBranch.createAndCount(
      [{ address: input.company.address, companyId }],
      { onConflict: "skip" }
    );
    await attachEvidenceForNewCompany(db, {
      companyId,
      institutionId: input.institutionId,
      organizationType: row.organizationType || "Not provided",
    });
  } else if (input.blocked) {
    await db.orm.public.RegistrationDesk.upsert({
      create: { applicantId, blocked: true },
      update: { blocked: true },
      conflictOn: ["applicantId"],
    });
  }

  await db.orm.public.VerificationEvent.create({
    action,
    actorId,
    newValues: {
      companyReviewStatus: status.companyReviewStatus,
      ownerId: String(actorId),
      status: status.status,
    },
    ownerId: actorId,
    previousOwner: row.ownerId,
    previousValues: {
      companyReviewStatus: "pending",
      ownerId: row.ownerId === null ? null : String(row.ownerId),
      status: "submitted",
    },
    reason: input.reason.length > 0 ? input.reason : null,
    reference: input.reference,
    text: JSON.stringify({ ...read(input.proposalText), message: outcome }),
  });
  noticeEvents.push({
    body: [outcome, input.reason].join("\n"),
    dedupeKey: `verification-decision-${String(row.id)}-${action}-${input.recipient.id}`,
    external: true,
    recipient: input.recipient,
    relatedId: input.reference,
    relatedType: "verification_request",
    title: `External host: ${row.companyName}`,
  });
};

interface RegistrationDecisionApplication {
  action: "approve" | "revision" | "reject";
  actor: Actor;
  actorId: bigint;
  affected: readonly string[];
  applicantId: bigint;
  blocked: boolean;
  category: string | undefined;
  companyId: bigint;
  companyRecordVersion: number;
  feedback: Record<string, string>;
  fields: Fields;
  institutionId: bigint;
  message: string;
  nextStatus: string;
  now: Date;
  recipient: { email: string; id: string; role: string };
  reference: string;
  row: DecisionRow;
  summary: string;
  text: string;
  userEmail: string;
}

const decisionReason = (
  action: string,
  category: string | undefined,
  summary: string
) => {
  if (action === "reject") {
    return `${category ?? ""}: ${summary}`;
  }

  return summary.length > 0 ? summary : null;
};

const applyRegistrationDecision = async (
  db: DatabaseClient,
  input: RegistrationDecisionApplication,
  noticeEvents: VerificationNoticeEvent[]
) => {
  const { action, applicantId, companyId, actorId, row } = input;

  if (action === "approve") {
    await approveCompany(
      db,
      input.fields,
      companyId,
      applicantId,
      actorId,
      input.companyRecordVersion,
      input.userEmail,
      input.now
    );
    await attachEvidenceForNewCompany(db, {
      companyId,
      institutionId: input.institutionId,
      organizationType: input.fields["organizationType"] ?? "",
    });
  } else {
    await db.orm.public.Company
      .where({ id: companyId, recordVersion: input.companyRecordVersion })
      .updateFirst((x, { fns }) => ({
        recordVersion: fns.raw`${x.recordVersion} + 1`.returns('pg/int4@1'),
        status: action === "revision" ? "needs_revision" : "rejected",
      }));

    if (input.blocked) {
      await db.orm.public.RegistrationDesk.upsert({
        create: { applicantId, blocked: true },
        update: { blocked: true },
        conflictOn: ["applicantId"],
      });
    }
  }

  await db.orm.public.VerificationEvent.create({
    action,
    actorId,
    newValues: {
      ownerId: String(actorId),
      status: input.nextStatus,
    },
    ownerId: actorId,
    previousOwner: row.ownerId,
    previousValues: {
      ownerId: row.ownerId === null ? null : String(row.ownerId),
      status: row.status,
    },
    reason: decisionReason(action, input.category, input.summary),
    reference: input.reference,
    text: input.text,
  });
  noticeEvents.push({
    body: [
      input.reference,
      ...Object.entries(registrationLabels)
        .filter(([key]) => input.affected.includes(key))
        .map(([key, label]) => `${label}: ${input.feedback[key]}`),
      input.summary,
      input.message,
    ]
      .filter(Boolean)
      .join("\n"),
    dedupeKey: `verification-decision-${String(row.id)}-${action}-${input.recipient.id}`,
    recipient: input.recipient,
    relatedId: input.reference,
    relatedType: "verification_request",
    title: `Company registration: ${input.nextStatus}`,
  });
};

const registrationDecisionAudit = (input: {
  action: string;
  actor: Actor;
  actorId: bigint;
  category: string | undefined;
  companyId: bigint;
  nextStatus: string;
  reference: string;
  row: DecisionRow;
  summary: string;
}) =>
  ({
    action: `verification.registration.${input.action}`,
    actorId: String(input.actorId),
    actorRole: input.actor.role,
    metadata: {
      category: input.action === "reject" ? (input.category ?? null) : null,
      decision: input.action,
      ownerId: String(input.actorId),
      reference: input.reference,
      status: input.nextStatus,
      summary: input.summary.length > 0 ? input.summary : null,
    },
    outcome: "done",
    previousValues: {
      ownerId: input.row.ownerId === null ? null : String(input.row.ownerId),
      status: input.row.status,
    },
    reason: decisionReason(input.action, input.category, input.summary),
    targetId: String(input.companyId),
    targetType: "company",
  }) satisfies AuditInput;

const decisionSubmissionValid = (input: {
  action: string;
  affected: readonly string[];
  category: string | undefined;
  confirmed: boolean;
  summary: string;
}) => {
  if (!input.confirmed) {
    return false;
  }

  if (input.action === "revision" && input.affected.length === 0) {
    return false;
  }

  if (input.action === "approve" && input.affected.length > 0) {
    return false;
  }

  return (
    input.action !== "reject" ||
    (input.summary.length > 0 &&
      rejectionCategories.some((value) => value === input.category))
  );
};

const decisionPreparation = async (
  db: DatabaseClient,
  actor: Actor,
  input: {
    action: string;
    affected: readonly string[];
    category: string | undefined;
    evidence: string;
    notes: string;
    reference: string;
    revision: number;
    source: string;
  }
) => {
  const context = await owned(db, actor, input.reference);

  if (!context || input.revision !== context.version.revision) {
    return null;
  }

  const { fields, row, version } = context;
  const proposal = row.kind === "proposal";

  if (
    !decisionPackageValid(
      {
        action: input.action,
        affected: input.affected,
        category: input.category,
        evidence: input.evidence,
        notes: input.notes,
        source: input.source,
      },
      proposal,
      fields,
      row.missing?.filter((key): key is string => key !== null) ?? []
    )
  ) {
    return null;
  }

  return { fields, proposal, row, version };
};

const advanceDecisionRequest = async (
  db: DatabaseClient,
  actor: Actor,
  row: DecisionRow,
  action: "approve" | "reject" | "revision",
  reference: string,
  text: string,
  now: Date
) => {
  const next = await transition(
    db,
    row,
    actor,
    {
      action,
      reference,
      text,
    },
    now
  );

  if (!next) {
    return null;
  }

  const changed = await db.orm.public.VerificationRequest
    .where({ id: row.id, version: row.version })
    .updateAndCount((x, { fns }) => ({
      ...next,
      activityAt: null,
      completedAt: action === "revision" ? null : now,
      reminded: false,
      version: fns.raw`${x.version} + 1`.returns('pg/int4@1'),
    }));

  return changed > 0 ? next : null;
};

export const decideRegistration = (
  actor: Actor,
  input: RegistrationDecisionInput,
  now: Date
) =>
  Effect.gen(function* decideRegistrationWorkflow() {
    const empty = {
      auditEvents: [],
      noticeEvents: [],
      value: false,
    } satisfies WorkflowResult<boolean>;

    const { action, category, confirmed, feedback, reference, revision } =
      input;

    const record = yield* reviewRecord({
      ...input,
      evidence: input.evidence ?? "",
      notes: input.notes ?? "",
      source: input.source ?? "",
      summary: input.summary ?? "",
    }).pipe(
      Effect.mapError((cause) =>
        isVerificationError(cause)
          ? cause
          : verificationDatabaseError("could_not_complete_the_action", cause)
      )
    );

    if (!record) {
      return empty;
    }

    const { evidence, notes, source } = record;
    const summary = input.summary?.trim() ?? "";
    const affected = keys.filter((key) => Boolean(feedback[key]?.trim()));

    if (
      !decisionSubmissionValid({
        action,
        affected,
        category,
        confirmed,
        summary,
      })
    ) {
      return empty;
    }

    const blocked = decisionBlocked(action, category);
    const message = decisionMessage(action, blocked);

    const text = decisionText(
      action,
      affected,
      feedback,
      category,
      message,
      summary
    );

    return yield* transaction(async (db: DatabaseClient) => {
      const prepared = await decisionPreparation(db, actor, {
        action,
        affected,
        category,
        evidence,
        notes,
        reference,
        revision,
        source,
      });

      if (prepared === null) {
        return empty;
      }

      const { fields, proposal, row, version } = prepared;

      const next = await advanceDecisionRequest(
        db,
        actor,
        row,
        action,
        reference,
        text,
        now
      );

      if (!next) {
        return empty;
      }

      const { applicantId, institutionId } = row;
      const { companyId } = version;

      const targets = await decisionTargets(db, {
        applicantId,
        companyId,
        institutionId,
        proposal,
        reference,
      });

      if (targets === null) {
        return empty;
      }

      const actorId = BigInt(actor.userId);
      const auditEvents: AuditInput[] = [];
      const noticeEvents: VerificationNoticeEvent[] = [];

      const recipient = {
        email: targets.user.email,
        id: String(targets.user.id),
        role: targets.user.role,
      };

      await decisionNote(
        db,
        { actor, actorId, companyId, notes, proposal, reference },
        auditEvents
      );

      const proposalReason = [
        ...Object.entries(proposalLabels)
          .filter(([key]) => affected.includes(key))
          .map(([key, label]) => `${label}: ${feedback[key]}`),
        summary,
      ]
        .filter(Boolean)
        .join("\n");

      await (proposal
        ? applyProposalDecision(
            db,
            {
              action,
              actorId,
              applicantId,
              blocked,
              company: targets.company,
              companyId,
              evidence,
              institutionId,
              notes,
              now,
              proposalText: text,
              reason: proposalReason,
              recipient,
              reference,
              revision,
              row,
              source,
            },
            noticeEvents
          )
        : applyRegistrationDecision(
            db,
            {
              action,
              actor,
              actorId,
              affected,
              applicantId,
              blocked,
              category,
              companyId,
              companyRecordVersion: targets.company.recordVersion,
              feedback,
              fields,
              institutionId,
              message,
              nextStatus: next.status,
              now,
              recipient,
              reference,
              row,
              summary,
              text,
              userEmail: targets.user.email,
            },
            noticeEvents
          ));

      auditEvents.push(
        registrationDecisionAudit({
          action,
          actor,
          actorId,
          category,
          companyId,
          nextStatus: next.status,
          reference,
          row,
          summary,
        })
      );

      return { auditEvents, noticeEvents, value: true };
    });
  });
