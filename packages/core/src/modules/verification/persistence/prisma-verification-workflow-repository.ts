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
import { resolveDuplicate } from "./workflow-duplicates";
import {
  adminVerificationAssignments,
  isVerificationEvidence,
  submitVerification,
  sweepVerification,
  updateVerification,
  verificationQueue,
} from "./workflow-queue";
import {
  decideRegistration,
  enqueueProposalWorkflow,
  proposalHistory,
  registrationDesk,
  registrationPreview,
  registrationReview,
  saveRegistration,
  withdrawProposal,
} from "./workflow-registration";
import { vacateRepresentativeWith } from "./workflow-vacancy";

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

const mapped = <A, E>(
  effect: Effect.Effect<A, E>,
  reason: VerificationDatabaseReason = "could_not_complete_the_action"
) =>
  effect.pipe(Effect.mapError((cause) => asVerificationError(cause, reason)));

export const createPrismaVerificationWorkflowRepository = () =>
  ({
    adminVerificationAssignments: (input) =>
      onDatabase(
        "could_not_read_the_requests",
        async (db) => await adminVerificationAssignments(db, input)
      ),
    decideRegistration: (input) =>
      mapped(decideRegistration(input.actor, input.input, input.now)),
    enqueueProposal: (input) =>
      onDatabase(
        "could_not_complete_the_action",
        async (db) =>
          await enqueueProposalWorkflow(
            db,
            input.actor,
            input.reference,
            input.companyId,
            input.business,
            input.now
          )
      ),
    authorityDesk,
    authorityReview,
    decideAuthority,
    isVerificationEvidence: (storageKey) =>
      onDatabase(
        "could_not_read_the_evidence_file",
        async (db) => await isVerificationEvidence(db, storageKey)
      ),
    resolveDuplicate: (input) =>
      onDatabase(
        "could_not_decide_the_request",
        async (db) => await resolveDuplicate(db, input)
      ),
    vacateRepresentative: (input) =>
      onDatabase(
        "could_not_complete_the_action",
        async (db) => await vacateRepresentativeWith(db, input)
      ),
    proposalHistory: (actor, reference) =>
      mapped(proposalHistory(actor, reference), "could_not_read_the_request"),
    registrationDesk: (actor, query) =>
      mapped(registrationDesk(actor, query), "could_not_read_the_requests"),
    registrationPreview: (input) =>
      mapped(
        registrationPreview(
          input.actor,
          input.reference,
          input.revision,
          input.item
        ),
        "could_not_read_the_evidence_file"
      ),
    registrationReview: (actor, reference) =>
      mapped(
        registrationReview(actor, reference),
        "could_not_read_the_request"
      ),
    saveRegistration: (input) =>
      mapped(saveRegistration(input.actor, input.input, input.now)),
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
    withdrawProposal: (input) =>
      onDatabase("could_not_complete_the_action", async (db) => {
        await withdrawProposal(db, input.applicantId, input.reference);
      }),
  }) satisfies VerificationWorkflowRepositoryContract;
