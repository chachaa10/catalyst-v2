import { createHash } from "node:crypto";

import type { Actor } from "@core/shared/actor";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Option, Schema } from "effect";

import { jpegRendition } from "./image-preview";
import { principal, transaction, transition } from "./queue";

const fieldValues = [
  "authority",
  "address",
  "registeredName",
  "fullName",
  "jobTitle",
  "email",
] as const;

type Field = (typeof fieldValues)[number];

const request = Schema.Struct({
  company: Schema.String,
  field: Schema.Literals(fieldValues),
  value: Schema.String,
  reason: Schema.String,
  evidence: Schema.String,
});

const snapshot = Schema.fromJsonString(
  Schema.Struct({
    ...request.fields,
    previous: Schema.String,
    version: Schema.Finite,
    applicant: Schema.String,
    from: Schema.optional(Schema.String),
  })
);

const eligible = {
  archivedAt: null,
  mergedIntoId: null,
  status: "verified",
  suspendedAt: null,
} as const;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const changeFields: ReadonlySet<Field> = new Set([
  "address",
  "registeredName",
  "fullName",
  "jobTitle",
]);

const valueLimitFor = (field: Field) => {
  if (field === "address") {
    return 500;
  }

  if (field === "registeredName") {
    return 255;
  }

  if (field === "fullName") {
    return 150;
  }

  if (field === "email") {
    return 254;
  }

  if (field === "jobTitle") {
    return 100;
  }

  return 0;
};

const hostSelect = {
  address: true,
  employerUserId: true,
  id: true,
  industry: true,
  recordVersion: true,
  registeredName: true,
  slug: true,
} as const;

interface HostRecord {
  address: string;
  employerUserId: bigint | null;
  id: bigint;
  industry: string;
  recordVersion: number;
  registeredName: string;
  slug: string;
}

interface UserRecord {
  email: string;
  id: bigint;
  institutionId: bigint | null;
  name: string;
  role: string;
}

const applicantContext = async (db: DatabaseClient, actor: Actor) => {
  if (actor.role !== "student" && actor.role !== "company_representative") {
    return null;
  }

  const user = await db.user.findFirst({
    where: {
      archivedAt: null,
      banned: false,
      id: BigInt(actor.userId),
      role: actor.role,
      status: "active",
    },
    select: { email: true, id: true, institutionId: true, name: true },
  });

  if (user === null) {
    return null;
  }

  const own =
    actor.role === "company_representative"
      ? await db.company.findFirst({
          orderBy: { id: "asc" },
          select: {
            address: true,
            id: true,
            institutionId: true,
            registeredName: true,
            slug: true,
            status: true,
          },
          where:
            user.institutionId === null
              ? { employerUserId: user.id }
              : { employerUserId: user.id, institutionId: user.institutionId },
        })
      : null;

  const institutionId = user.institutionId ?? own?.institutionId ?? null;

  if (institutionId === null) {
    return null;
  }

  return {
    email: user.email,
    id: user.id,
    institutionId,
    name: user.name,
    own,
    role: actor.role,
  };
};

type Applicant = NonNullable<Awaited<ReturnType<typeof applicantContext>>>;

const toDeskHost = (
  host: {
    address: string;
    employerUserId: bigint | null;
    registeredName: string;
    slug: string;
  },
  actorId: bigint
) => ({
  address: host.address,
  own: host.employerUserId === actorId,
  registeredName: host.registeredName,
  represented: host.employerUserId !== null,
  slug: host.slug,
});

export const authorityDesk = Effect.fn("authority.desk")(
  function* authorityDesk(actor: Actor, search?: string) {
    return yield* transaction(async (db) => {
      const context = await applicantContext(db, actor);

      if (context === null) {
        return null;
      }

      const query = (search ?? "").trim().slice(0, 255);
      const ownCompany = context.own;

      if (
        context.role === "company_representative" &&
        ownCompany !== null &&
        ownCompany.status !== "draft"
      ) {
        if (ownCompany.status !== "verified") {
          return [];
        }

        const host = await db.company.findFirst({
          select: hostSelect,
          where: {
            ...eligible,
            id: ownCompany.id,
            institutionId: context.institutionId,
          },
        });

        return host === null ? [] : [toDeskHost(host, context.id)];
      }

      if (query.length < 2) {
        return [];
      }

      const match = {
        ...eligible,
        institutionId: context.institutionId,
        registeredName: { contains: query, mode: "insensitive" as const },
      };

      const hosts = await db.company.findMany({
        orderBy: { registeredName: "asc" },
        select: hostSelect,
        take: 20,
        where:
          context.role === "student"
            ? { ...match, employerUserId: null }
            : match,
      });

      return hosts.map((host) => toDeskHost(host, context.id));
    });
  }
);

const notify = async (
  db: DatabaseClient,
  row: { companyName: string; id: bigint; reference: string },
  recipientId: bigint,
  title: string,
  detail = ""
) => {
  await db.notification.create({
    data: {
      body: [
        `${row.companyName}: ${title}.`,
        `Reference ${row.reference}.`,
        detail.trim(),
      ]
        .filter(Boolean)
        .join(" "),
      notificationType: "company_verification",
      recipientId,
      slug: crypto.randomUUID(),
      subjectId: row.id,
      subjectSlug: row.reference,
      subjectType: "verification_request",
      title,
    },
  });
};

const emailKey = (id: bigint) => `authority-email:${id}`;

const digest = (email: string, proof: string) =>
  createHash("sha256")
    .update(JSON.stringify([email, proof]))
    .digest("hex");

export const issueAuthorityEmail = Effect.fn("authority.issueEmail")(
  function* issueAuthorityEmail(actor: Actor, address: string) {
    return yield* transaction(async (db) => {
      const email = address.trim().toLowerCase();

      if (
        actor.role !== "company_representative" ||
        email.length > 254 ||
        !emailPattern.test(email)
      ) {
        return null;
      }

      const context = await applicantContext(db, actor);

      if (
        context === null ||
        context.own === null ||
        context.own.status !== "verified" ||
        email === context.email.trim().toLowerCase()
      ) {
        return null;
      }

      const taken = await db.user.findFirst({
        select: { id: true },
        where: {
          email: { equals: email, mode: "insensitive" },
          id: { not: context.id },
        },
      });

      if (taken !== null) {
        return null;
      }

      await db.$queryRaw`SELECT id FROM users WHERE id = ${context.id} FOR UPDATE`;

      const identifier = emailKey(context.id);
      const now = new Date();

      const recent = await db.verification.findFirst({
        select: { id: true },
        where: {
          createdAt: { gt: new Date(now.getTime() - 60_000) },
          identifier,
        },
      });

      if (recent !== null) {
        return null;
      }

      const proof = crypto.randomUUID();

      await db.verification.updateMany({
        data: { expiresAt: now },
        where: { identifier },
      });
      await db.verification.create({
        data: {
          expiresAt: new Date(now.getTime() + 900_000),
          identifier,
          value: digest(email, proof),
        },
      });

      return proof;
    });
  }
);

const consumeProof = async (
  db: DatabaseClient,
  id: bigint,
  email: string,
  proof: string
) => {
  const result = await db.verification.updateMany({
    data: { expiresAt: new Date() },
    where: {
      expiresAt: { gt: new Date() },
      identifier: emailKey(id),
      value: digest(email, proof),
    },
  });

  return result.count === 1;
};

const allowedAuthorityRequest = async (
  db: DatabaseClient,
  actor: Actor,
  context: Applicant,
  previous: bigint | null,
  reason: string
) => {
  if (actor.role !== "company_representative" || previous === context.id) {
    return false;
  }

  if (previous !== null && reason.length === 0) {
    return false;
  }

  if (context.own !== null && context.own.status !== "draft") {
    return false;
  }

  const authorized = await db.companyRepresentative.findFirst({
    select: { id: true },
    where: {
      isAuthorizedRepresentative: true,
      status: "active",
      userId: context.id,
    },
  });

  if (authorized !== null) {
    return false;
  }

  const pending = await db.verificationRequest.findFirst({
    select: { id: true },
    where: {
      applicantId: context.id,
      completedAt: null,
      kind: { in: ["claim", "registration", "replacement"] },
    },
  });

  return pending === null;
};

const allowedChangeRequest = (
  actor: Actor,
  context: Applicant,
  input: { field: Field; reason: string; value: string },
  previous: bigint | null
) => {
  if (input.reason.length === 0 || input.value.length === 0) {
    return false;
  }

  if (actor.role === "student") {
    const supported =
      input.field === "address" || input.field === "registeredName";

    return previous === null && supported;
  }

  if (actor.role !== "company_representative" || previous !== context.id) {
    return false;
  }

  if (input.field === "email") {
    return (
      emailPattern.test(input.value) &&
      input.value.toLowerCase() !== context.email.trim().toLowerCase()
    );
  }

  return changeFields.has(input.field);
};

const allowedRequest = async (
  db: DatabaseClient,
  actor: Actor,
  context: Applicant,
  input: { field: Field; reason: string; value: string },
  previous: bigint | null
) => {
  if (input.field === "authority") {
    return await allowedAuthorityRequest(
      db,
      actor,
      context,
      previous,
      input.reason
    );
  }

  return allowedChangeRequest(actor, context, input, previous);
};

const currentValueFor = async (
  db: DatabaseClient,
  context: Applicant,
  host: HostRecord,
  field: Field
) => {
  if (field === "address") {
    return host.address;
  }

  if (field === "registeredName") {
    return host.registeredName;
  }

  if (field === "email") {
    return context.email;
  }

  const representative = await db.companyRepresentative.findFirst({
    select: { fullName: true, jobTitle: true },
    where: {
      companyId: host.id,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: context.id,
    },
  });

  if (field === "fullName") {
    return representative?.fullName ?? "";
  }

  return field === "jobTitle" ? (representative?.jobTitle ?? "") : "";
};

const kindFor = (field: Field, previous: bigint | null) => {
  if (field !== "authority") {
    return "change";
  }

  return previous === null ? "claim" : "replacement";
};

const createAuthorityRequest = async (
  db: DatabaseClient,
  actor: Actor,
  input: typeof request.Type,
  values: { evidence: string; reason: string; value: string; proof: string }
) => {
  const context = await applicantContext(db, actor);

  if (context === null) {
    return null;
  }

  const host = await db.company.findFirst({
    select: hostSelect,
    where: {
      ...eligible,
      institutionId: context.institutionId,
      slug: input.company,
    },
  });

  if (host === null) {
    return null;
  }

  const previous = host.employerUserId;

  const allowed = await allowedRequest(
    db,
    actor,
    context,
    { field: input.field, reason: values.reason, value: values.value },
    previous
  );

  if (!allowed) {
    return null;
  }

  if (
    input.field === "email" &&
    !(await consumeProof(db, context.id, values.value, values.proof))
  ) {
    return null;
  }

  const kind = kindFor(input.field, previous);
  const reference = crypto.randomUUID();
  let from = "";

  if (input.field !== "authority") {
    from = await currentValueFor(db, context, host, input.field);
  }

  const row = await db.verificationRequest.create({
    data: {
      applicantId: context.id,
      city: "",
      companyName: host.registeredName,
      duplicates: [],
      events: { create: { action: "submit", actorId: context.id } },
      industry: host.industry,
      institutionId: context.institutionId,
      kind,
      missing: [],
      organizationType: "",
      province: "",
      reference,
    },
    select: { companyName: true, id: true, reference: true },
  });

  await db.registrationVersion.create({
    data: {
      companyId: host.id,
      payload: JSON.stringify({
        ...input,
        applicant: context.name,
        evidence: values.evidence,
        field: input.field,
        from,
        previous: previous?.toString() ?? "",
        reason: values.reason,
        value: values.value,
        version: host.recordVersion,
      }),
      reference,
      revision: 1,
    },
  });

  if (kind === "replacement" && previous !== null) {
    await notify(
      db,
      row,
      previous,
      "Replacement requested. You retain access until approval"
    );
  }

  return reference;
};

export const requestAuthority = Effect.fn("authority.request")(
  function* requestAuthority(actor: Actor, raw: Record<string, string>) {
    const decoded = Schema.decodeUnknownOption(request)(raw);

    if (Option.isNone(decoded)) {
      return null;
    }

    const input = decoded.value;
    const reason = input.reason.trim();
    const rawValue = input.value.trim();
    const value = input.field === "email" ? rawValue.toLowerCase() : rawValue;

    if (
      input.evidence.length > 1_600_000 ||
      reason.length > 1000 ||
      value.length > valueLimitFor(input.field) ||
      (input.field !== "authority" && value.length === 0)
    ) {
      return null;
    }

    const evidence = yield* jpegRendition(input.evidence);

    if (!evidence) {
      return null;
    }

    return yield* transaction(
      async (db) =>
        await createAuthorityRequest(db, actor, input, {
          evidence,
          proof: raw["proof"] ?? "",
          reason,
          value,
        })
    );
  }
);

const owned = async (db: DatabaseClient, actor: Actor, reference: string) => {
  if (actor.role !== "auditor") {
    return null;
  }

  const user = await principal(db, actor);

  if (user === null || user.institutionId === null) {
    return null;
  }

  const row = await db.verificationRequest.findFirst({
    where: {
      completedAt: null,
      institutionId: user.institutionId,
      kind: { in: ["claim", "replacement", "change"] },
      ownerId: user.id,
      reference,
    },
  });

  if (row === null) {
    return null;
  }

  const available = await transition(
    db,
    row,
    actor,
    { action: "note", reference, text: "review" },
    new Date()
  );

  if (available === null) {
    return null;
  }

  const version = await db.registrationVersion.findUnique({
    where: { reference_revision: { reference, revision: 1 } },
  });

  const parsed = Schema.decodeUnknownOption(snapshot)(version?.payload);

  return version !== null && Option.isSome(parsed)
    ? { companyId: version.companyId, input: parsed.value, row }
    : null;
};

type ReviewContext = NonNullable<Awaited<ReturnType<typeof owned>>>;

export const authorityReview = Effect.fn("authority.review")(
  function* authorityReview(actor: Actor, reference: string) {
    return yield* transaction(async (db) => {
      const context = await owned(db, actor, reference);

      if (context === null) {
        return null;
      }

      const { input, row } = context;
      const value = input.field === "authority" ? "" : input.value;

      return {
        applicant: input.applicant,
        company: row.companyName,
        evidence: input.evidence,
        field: input.field,
        from: input.from ?? "",
        kind: row.kind,
        reason: input.reason,
        value,
      };
    });
  }
);

const detachDrafts = async (
  db: DatabaseClient,
  applicantId: bigint,
  now: Date
) => {
  const drafts = await db.company.findMany({
    select: { id: true },
    where: { employerUserId: applicantId, status: "draft" },
  });

  const draftIds = drafts.map((draft) => draft.id);

  if (draftIds.length === 0) {
    return;
  }

  await db.company.updateMany({
    data: { employerUserId: null },
    where: { id: { in: draftIds }, status: "draft" },
  });
  await db.companyRepresentative.updateMany({
    data: {
      isAuthorizedRepresentative: false,
      status: "replaced",
      validTo: now,
    },
    where: {
      companyId: { in: draftIds },
      status: "active",
      userId: applicantId,
    },
  });
};

const retireOutgoing = async (db: DatabaseClient, previous: bigint) => {
  await db.employerClaim.updateMany({
    data: { status: "cancelled" },
    where: { claimantId: previous, status: "approved" },
  });
  await db.session.deleteMany({
    where: { OR: [{ impersonatedById: previous }, { userId: previous }] },
  });
};

const replace = async (
  db: DatabaseClient,
  context: ReviewContext,
  user: UserRecord,
  host: HostRecord,
  now: Date
) => {
  const {
    companyId,
    row: { applicantId, institutionId },
  } = context;

  const previous = host.employerUserId;

  if (
    user.role !== "company_representative" ||
    (user.institutionId !== null && user.institutionId !== institutionId) ||
    previous === applicantId
  ) {
    return false;
  }

  const pendingRegistration = await db.verificationRequest.findFirst({
    select: { id: true },
    where: { applicantId, completedAt: null, kind: "registration" },
  });

  const otherCompany = await db.company.findFirst({
    select: { id: true },
    where: {
      employerUserId: applicantId,
      id: { not: companyId },
      status: { not: "draft" },
    },
  });

  const authorizedElsewhere = await db.companyRepresentative.findFirst({
    select: { id: true },
    where: {
      companyId: { not: companyId },
      isAuthorizedRepresentative: true,
      status: "active",
      userId: applicantId,
    },
  });

  if (
    pendingRegistration !== null ||
    otherCompany !== null ||
    authorizedElsewhere !== null
  ) {
    return false;
  }

  await detachDrafts(db, applicantId, now);

  const scopes = [
    { companyId, isAuthorizedRepresentative: true, status: "active" as const },
    ...(previous === null
      ? []
      : [
          { companyId, status: "active" as const, userId: previous },
          {
            isAuthorizedRepresentative: true,
            status: "active" as const,
            userId: previous,
          },
        ]),
  ];

  await db.companyRepresentative.updateMany({
    data: {
      isAuthorizedRepresentative: false,
      status: "replaced",
      validTo: now,
    },
    where: { OR: scopes },
  });

  await db.companyRepresentative.create({
    data: {
      companyId,
      email: user.email.slice(0, 254),
      fullName: user.name.slice(0, 150),
      isAuthorizedRepresentative: true,
      slug: crypto.randomUUID(),
      status: "active",
      userId: applicantId,
      validFrom: now,
    },
  });

  await db.employerClaim.updateMany({
    data: { status: "cancelled" },
    where: { companyId, status: "approved" },
  });

  if (previous !== null) {
    await retireOutgoing(db, previous);
  }

  return true;
};

const changeEmail = async (db: DatabaseClient, context: ReviewContext) => {
  const {
    companyId,
    input,
    row: { applicantId },
  } = context;

  const email = input.value;

  if (!emailPattern.test(email)) {
    return false;
  }

  const taken = await db.user.findFirst({
    select: { id: true },
    where: {
      email: { equals: email, mode: "insensitive" },
      id: { not: applicantId },
    },
  });

  if (taken !== null) {
    return false;
  }

  await db.user.update({
    data: { email, emailVerified: true },
    where: { id: applicantId },
  });
  await db.companyRepresentative.updateMany({
    data: { email },
    where: { companyId, status: "active", userId: applicantId },
  });
  await db.session.deleteMany({
    where: { OR: [{ impersonatedById: applicantId }, { userId: applicantId }] },
  });

  return true;
};

const changeFullName = async (db: DatabaseClient, context: ReviewContext) => {
  const {
    companyId,
    input,
    row: { applicantId },
  } = context;

  const updated = await db.companyRepresentative.updateMany({
    data: { fullName: input.value },
    where: {
      companyId,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: applicantId,
    },
  });

  if (updated.count === 0) {
    return false;
  }

  await db.user.update({
    data: { name: input.value },
    where: { id: applicantId },
  });

  return true;
};

const changeJobTitle = async (db: DatabaseClient, context: ReviewContext) => {
  const {
    companyId,
    input,
    row: { applicantId },
  } = context;

  const updated = await db.companyRepresentative.updateMany({
    data: { jobTitle: input.value },
    where: {
      companyId,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: applicantId,
    },
  });

  return updated.count > 0;
};

const change = async (
  db: DatabaseClient,
  context: ReviewContext,
  user: UserRecord,
  host: HostRecord
) => {
  const {
    input: { field },
    row: { applicantId, institutionId },
  } = context;

  if (field === "address" || field === "registeredName") {
    if (host.employerUserId === null) {
      return user.role === "student" && user.institutionId === institutionId;
    }

    return (
      user.role === "company_representative" &&
      host.employerUserId === applicantId
    );
  }

  if (
    host.employerUserId === null ||
    user.role !== "company_representative" ||
    host.employerUserId !== applicantId
  ) {
    return false;
  }

  if (field === "email") {
    return await changeEmail(db, context);
  }

  if (field === "fullName") {
    return await changeFullName(db, context);
  }

  if (field === "jobTitle") {
    return await changeJobTitle(db, context);
  }

  return false;
};

interface HostUpdate {
  address?: string;
  employerUserId?: bigint;
  recordVersion: { increment: number };
  registeredName?: string;
}

const apply = async (db: DatabaseClient, context: ReviewContext, now: Date) => {
  const { companyId, input, row } = context;
  const { applicantId, institutionId } = row;

  await db.$queryRaw`SELECT id FROM companies WHERE id = ${companyId} FOR UPDATE`;

  const host = await db.company.findFirst({
    select: hostSelect,
    where: {
      ...eligible,
      id: companyId,
      institutionId,
      recordVersion: input.version,
    },
  });

  if (
    host === null ||
    (host.employerUserId?.toString() ?? "") !== input.previous
  ) {
    return false;
  }

  await db.$queryRaw`SELECT id FROM users WHERE id = ${applicantId} FOR UPDATE`;

  const user = await db.user.findFirst({
    select: {
      email: true,
      id: true,
      institutionId: true,
      name: true,
      role: true,
    },
    where: {
      archivedAt: null,
      banned: false,
      id: applicantId,
      OR: [{ institutionId }, { institutionId: null }],
      status: "active",
    },
  });

  if (user === null) {
    return false;
  }

  if (input.field === "authority") {
    if (
      user.role !== "company_representative" ||
      !(await replace(db, context, user, host, now))
    ) {
      return false;
    }

    await db.company.update({
      data: {
        employerUserId: applicantId,
        recordVersion: { increment: 1 },
        vacantAt: null,
        vacancyReason: null,
      },
      where: { id: companyId },
    });

    return true;
  }

  if (!(await change(db, context, user, host))) {
    return false;
  }

  const data: HostUpdate = { recordVersion: { increment: 1 } };

  if (input.field === "address") {
    data.address = input.value;
  }

  if (input.field === "registeredName") {
    data.registeredName = input.value;
  }

  await db.company.update({ data, where: { id: companyId } });

  return true;
};

const decisionTitle = (kind: string, status: string) => {
  if (kind === "claim") {
    return `Company claim ${status}`;
  }

  if (kind === "replacement") {
    return `Replacement ${status}`;
  }

  return `Protected change ${status}`;
};

export const decideAuthority = Effect.fn("authority.decide")(
  function* decideAuthority(
    actor: Actor,
    reference: string,
    action: "approve" | "reject",
    text: string
  ) {
    const reason = text.trim();

    if (
      reason.length === 0 ||
      reason.length > 1000 ||
      !(action === "approve" || action === "reject")
    ) {
      return false;
    }

    return yield* transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM verification_requests WHERE reference = ${reference} FOR UPDATE`;

      const context = await owned(db, actor, reference);

      if (context === null) {
        return false;
      }

      const { input, row } = context;
      const now = new Date();

      if (action === "approve" && !(await apply(db, context, now))) {
        return false;
      }

      const status = action === "approve" ? "approved" : "rejected";

      const updated = await db.verificationRequest.updateMany({
        data: {
          completedAt: now,
          status,
          version: { increment: 1 },
        },
        where: { completedAt: null, id: row.id, version: row.version },
      });

      if (updated.count === 0) {
        return false;
      }

      await db.verificationEvent.create({
        data: {
          action,
          actorId: BigInt(actor.userId),
          ownerId: row.ownerId,
          previousOwner: row.ownerId,
          reference,
          text: reason,
        },
      });

      const title = decisionTitle(row.kind, status);
      await notify(db, row, row.applicantId, title, reason);

      if (row.kind === "replacement" && input.previous.length > 0) {
        const outgoingId = BigInt(input.previous);

        if (outgoingId !== row.applicantId) {
          await notify(db, row, outgoingId, title, reason);
        }
      }

      return true;
    });
  }
);
