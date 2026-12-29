import { AsyncLocalStorage } from "node:async_hooks";

import { createPrismaClient } from "@catalyst-v2/db";
import type { Database } from "@catalyst-v2/db";

import { ENV } from "@/env.server";

const requestDatabase = new AsyncLocalStorage<Database>();

let standaloneDatabase: Database | undefined;

const currentDatabase = () => {
  const scoped = requestDatabase.getStore();

  if (scoped !== undefined) {
    return scoped;
  }

  standaloneDatabase ??= createPrismaClient(ENV);

  return standaloneDatabase;
};

const databaseMethodKeys = [
  "$connect",
  "$disconnect",
  "$executeRaw",
  "$executeRawUnsafe",
  "$queryRaw",
  "$queryRawUnsafe",
  "$transaction",
] as const satisfies readonly (keyof Database)[];

type DatabaseMethodKey = (typeof databaseMethodKeys)[number];

const databaseKeys = [
  ...databaseMethodKeys,
  "academicTerm",
  "account",
  "accountCorrectionRequest",
  "adviserAssignment",
  "announcement",
  "announcementFile",
  "announcementReceipt",
  "application",
  "applicationDraft",
  "auditLog",
  "certificateReceipt",
  "pefEvent",
  "communicationThread",
  "company",
  "companyChangeRequest",
  "companyComplaint",
  "companyDocument",
  "companyRepresentative",
  "companyVerificationReview",
  "companyDuplicateReview",
  "dailyJournal",
  "documentSubmission",
  "documentSubmissionVersion",
  "employerClaim",
  "enrollment",
  "evidenceObligation",
  "evidenceRule",
  "evidenceVersion",
  "externalPlacementRequest",
  "featureFlag",
  "file",
  "institution",
  "interviewRescheduleRequest",
  "interviewRound",
  "job",
  "narrativeDraft",
  "narrativeReview",
  "notification",
  "offer",
  "overtimeAuthorization",
  "offerExtensionRequest",
  "permissionGrant",
  "placement",
  "placementChangeRequest",
  "placementHold",
  "placementLedger",
  "placementMoaCoverage",
  "placementMoaProposal",
  "moaSharedAgreement",
  "policyAcceptance",
  "policyDocument",
  "posting",
  "postingBranch",
  "postingProgram",
  "postingSkill",
  "privacyRequest",
  "program",
  "programCohortSettings",
  "proposalReview",
  "rateLimit",
  "requirement",
  "requirementTemplate",
  "section",
  "session",
  "skill",
  "staffProfile",
  "studentBookmark",
  "studentProfile",
  "studentSavedSearch",
  "studentSkill",
  "systemSetting",
  "threadMessage",
  "threadMessageFile",
  "threadParticipant",
  "timeRecord",
  "twoFactor",
  "user",
  "verification",
  "companyBranch",
  "registrationDesk",
  "registrationVersion",
  "verificationEvent",
  "verificationRequest",
  "weeklyReport",
  "weeklyReportVersion",
] as const satisfies readonly (keyof Database)[];

const databaseKeySet = new Set<PropertyKey>(databaseKeys);
const databaseMethodKeySet = new Set<PropertyKey>(databaseMethodKeys);

const isDatabaseKey = (property: PropertyKey): property is keyof Database =>
  databaseKeySet.has(property);

const isDatabaseMethod = (
  property: keyof Database
): property is DatabaseMethodKey => databaseMethodKeySet.has(property);

const methodFor = (client: Database, property: DatabaseMethodKey) => {
  switch (property) {
    case "$connect": {
      return client.$connect.bind(client);
    }

    case "$disconnect": {
      return client.$disconnect.bind(client);
    }

    case "$executeRaw": {
      return client.$executeRaw.bind(client);
    }

    case "$executeRawUnsafe": {
      return client.$executeRawUnsafe.bind(client);
    }

    case "$queryRaw": {
      return client.$queryRaw.bind(client);
    }

    case "$queryRawUnsafe": {
      return client.$queryRawUnsafe.bind(client);
    }

    case "$transaction": {
      return client.$transaction.bind(client);
    }

    default: {
      return null;
    }
  }
};

const databasePropertyOf = (property: PropertyKey) => {
  if (!isDatabaseKey(property)) {
    return null;
  }

  const client = currentDatabase();

  if (isDatabaseMethod(property)) {
    return methodFor(client, property);
  }

  return client[property];
};

function createDatabaseProxy(): Database;
function createDatabaseProxy() {
  return new Proxy(
    {},
    {
      get: (...traps) => databasePropertyOf(traps[1]),
    }
  );
}

export const db = createDatabaseProxy();

export const createRequestDatabase = () => createPrismaClient(ENV);

export const withRequestDatabase = async <A>(
  database: Database,
  use: () => Promise<A>
) => {
  try {
    return await requestDatabase.run(database, use);
  } finally {
    await database.$disconnect();
  }
};
