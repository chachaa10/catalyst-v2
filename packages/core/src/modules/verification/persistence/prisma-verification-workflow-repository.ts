import type { VerificationWorkflowRepositoryContract } from "@core/modules/verification/application/ports/verification-workflow-repository";
import {
  isVerificationError,
  verificationDatabaseError,
} from "@core/modules/verification/application/verification-errors";
import type { VerificationDatabaseReason } from "@core/modules/verification/application/verification-errors";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  authorityDesk,
  authorityReview,
  decideAuthority,
  issueAuthorityEmail,
  requestAuthority,
} from "./workflow-authority";
import {
  adminVerificationAssignments,
  isVerificationEvidence,
  submitVerification,
  sweepVerification,
  updateVerification,
  verificationQueue,
} from "./workflow-queue";

const asVerificationError = (
  cause: unknown,
  reason: VerificationDatabaseReason
) =>
  isVerificationError(cause) ? cause : verificationDatabaseError(reason, cause);

const onDatabase = <A>(
  reason: VerificationDatabaseReason,
  work: (db: DatabaseClient) => Promise<A>
) =>
  withActiveDatabase((db) =>
    Effect.tryPromise({
      catch: (cause) => asVerificationError(cause, reason),
      try: async () => await work(db),
    })
  );

export const createPrismaVerificationWorkflowRepository = () =>
  ({
    adminVerificationAssignments: (input) =>
      onDatabase(
        "could_not_read_the_requests",
        async (db) => await adminVerificationAssignments(db, input)
      ),
    authorityDesk,
    authorityReview,
    decideAuthority,
    isVerificationEvidence: (storageKey) =>
      onDatabase(
        "could_not_read_the_evidence_file",
        async (db) => await isVerificationEvidence(db, storageKey)
      ),
    issueAuthorityEmail: (actor, address, now) =>
      issueAuthorityEmail({ actor, address, now }),
    requestAuthority,
    submitVerification: (input) =>
      onDatabase(
        "could_not_complete_the_action",
        async (db) => await submitVerification(db, input)
      ),
    sweepVerification: (now) =>
      onDatabase(
        "could_not_complete_the_action",
        async (db) => await sweepVerification(db, now)
      ),
    updateVerification: (input) =>
      onDatabase(
        "could_not_complete_the_action",
        async (db) => await updateVerification(db, input)
      ),
    verificationQueue: (input) =>
      onDatabase(
        "could_not_read_the_requests",
        async (db) => await verificationQueue(db, input)
      ),
  }) satisfies VerificationWorkflowRepositoryContract;
