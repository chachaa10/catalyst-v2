import type { Database } from "@catalyst-v2/db";
import {
  ApplicationNotFoundError,
  ApplicationReviewPort,
  getApplication,
  listApplications,
} from "@core/modules/applications/applications.public";
import type {
  ApplicationReviewPortContract,
  ApplicationRow,
  ApplicationsQuery,
} from "@core/modules/applications/applications.public";
import {
  DenialAuditWriter,
  IdentityRepository,
} from "@core/modules/identity/identity.public";
import type {
  IdentityRepositoryContract,
  PermissionGrantRow,
} from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { DatabaseService } from "@core/shared/database";
import { TransactionService } from "@core/shared/transaction";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

const fakeDatabase = Schema.decodeUnknownSync(
  Schema.declare<Database>(
    (value): value is Database => typeof value === "object" && value !== null
  )
)({});

const activeTransaction = TransactionService.of({
  active: true,
  db: fakeDatabase,
});

const databaseService = DatabaseService.of({ db: fakeDatabase });

const actor: Actor = {
  assignmentId: "admin-1",
  role: "admin",
  scopeId: "institution-1",
  scopeType: "institution",
  userId: "7",
};

const row = {
  applicationId: "application-1",
  attemptNumber: 1,
  branchName: null,
  companyName: "Acme",
  nextStepAt: null,
  nextStepNote: null,
  offerDeadline: null,
  offerStatus: null,
  outcome: "submitted",
  postingId: "posting-1",
  postingTitle: "Developer Intern",
  programCode: "BSIT",
  readAt: null,
  recordVersion: 1,
  status: "submitted",
  studentName: "Olga Offered",
  submittedAt: "2026-06-01T00:00:00.000Z",
  withdrawalReason: null,
  yearLevel: 3,
} satisfies ApplicationRow;

const unusedIdentity = {
  consumeInvitationActivation: () => Effect.die("unexpected activation"),
  countActiveAdmins: Effect.die("unexpected admin count"),
  countActiveAuditors: Effect.die("unexpected auditor count"),
  notifyAuditorDeactivation: () => Effect.die("unexpected auditor notice"),
  createAssignment: () => Effect.die("unexpected assignment"),
  createDeploymentAdmin: () => Effect.die("unexpected deployment admin"),
  createInvitation: () => Effect.die("unexpected invitation"),
  deactivateAdminForDeployment: () => Effect.die("unexpected deployment"),
  deleteMfaEnrollmentSetup: () => Effect.die("unexpected mfa delete"),
  enqueueRecoveryEmail: () => Effect.die("unexpected recovery email"),
  graduateAccess: () => Effect.succeed("regular" as const),
  deactivateGraduates: () => Effect.die("unexpected deactivation"),
  findActiveByUser: () => Effect.die("unexpected user lookup"),
  findActiveGrant: () => Effect.die("unexpected grant lookup"),
  findAdminsForDeployment: Effect.die("unexpected deployment lookup"),
  findInvitationActivation: () => Effect.die("unexpected activation"),
  findRecoveryAdmin: () => Effect.die("unexpected recovery admin"),
  findRecoveryChallenge: () => Effect.die("unexpected recovery challenge"),
  findRecoveryTarget: () => Effect.die("unexpected recovery target"),
  getAccountProfile: () => Effect.die("unexpected profile"),
  getAccountSecurity: () => Effect.die("unexpected account security"),
  getStaffAccount: () => Effect.die("unexpected staff account"),
  hasPendingInvitation: () => Effect.die("unexpected invitation lookup"),
  hasUserWithEmail: () => Effect.die("unexpected email lookup"),
  listGrants: Effect.die("unexpected grant list"),
  listStaff: () => Effect.die("unexpected staff list"),
  publishGrants: () => Effect.die("unexpected grant publish"),
  readMfaEnrollmentSetup: () => Effect.die("unexpected mfa read"),
  recordDeploymentAudit: () => Effect.die("unexpected deployment audit"),
  replaceRecoveryCredential: () => Effect.die("unexpected recovery replace"),
  revokeAccountSession: () => Effect.die("unexpected session revoke"),
  revokeOtherAccountSessions: () => Effect.die("unexpected sessions revoke"),
  saveGrants: () => Effect.die("unexpected grant save"),
  setAccountActive: () => Effect.die("unexpected account state"),
  storeMfaEnrollmentSetup: () => Effect.die("unexpected mfa store"),
  storeRecoveryChallenge: () => Effect.die("unexpected recovery store"),
  updateDisplayName: () => Effect.die("unexpected display name"),
  userExists: () => Effect.die("unexpected user existence"),
} satisfies Omit<IdentityRepositoryContract, "grantsForRole">;

const identityRepository = {
  ...unusedIdentity,
  grantsForRole: (role: Actor["role"]) =>
    Effect.succeed([
      {
        action: "read",
        allowed: true,
        resource: "application",
        role,
      } satisfies PermissionGrantRow,
    ]),
} satisfies IdentityRepositoryContract;

const unusedReviewPort = {
  addInterview: () => Effect.die("unexpected interview"),
  bulkReviewApplications: () => Effect.die("unexpected bulk review"),
  cancelInterview: () => Effect.die("unexpected interview cancel"),
  changeInterview: () => Effect.die("unexpected interview change"),
  decideInterviewReschedule: () => Effect.die("unexpected reschedule"),
  recordInterviewAttendance: () => Effect.die("unexpected attendance"),
  compareApplications: () => Effect.die("unexpected application compare"),
  getApplication: () => Effect.die("unexpected application read"),
  getApplicationDocument: () => Effect.die("unexpected application document"),
  listApplications: () => Effect.die("unexpected application list"),
  reviewApplication: () => Effect.die("unexpected review"),
} satisfies ApplicationReviewPortContract;

const denialAuditWriter = DenialAuditWriter.of({
  append: () => Effect.void,
});

describe("Applications use case with a fake port", () => {
  it("lists applications without a database", async () => {
    let seen: ApplicationsQuery | null = null;

    const port = {
      ...unusedReviewPort,
      listApplications: (query: ApplicationsQuery) => {
        seen = query;

        return Effect.succeed([row]);
      },
    } satisfies ApplicationReviewPortContract;

    const result = await Effect.runPromise(
      listApplications({
        actor,
        search: "  acme  ",
        status: "submitted",
      }).pipe(
        Effect.provideService(ApplicationReviewPort, port),
        Effect.provideService(IdentityRepository, identityRepository),
        Effect.provideService(DenialAuditWriter, denialAuditWriter),
        Effect.provideService(TransactionService, activeTransaction),
        Effect.provideService(DatabaseService, databaseService)
      )
    );

    expect({ result, seen }).toStrictEqual({
      result: [row],
      seen: { actor, search: "acme", status: "submitted" },
    });
  });

  it("maps a missing application from the fake port to a not found error", async () => {
    const port = {
      ...unusedReviewPort,
      getApplication: () => Effect.succeed(null),
    } satisfies ApplicationReviewPortContract;

    const failure = await Effect.runPromise(
      getApplication({ actor, applicationId: "missing" }).pipe(
        Effect.provideService(ApplicationReviewPort, port),
        Effect.provideService(IdentityRepository, identityRepository),
        Effect.provideService(DenialAuditWriter, denialAuditWriter),
        Effect.provideService(TransactionService, activeTransaction),
        Effect.provideService(DatabaseService, databaseService),
        Effect.match({
          onFailure: (error) => error,
          onSuccess: () => null,
        })
      )
    );

    expect(failure).toBeInstanceOf(ApplicationNotFoundError);
    expect(failure).toMatchObject({ reason: "application", transient: false });
  });
});
