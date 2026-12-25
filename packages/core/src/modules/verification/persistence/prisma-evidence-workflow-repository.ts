import type { EvidenceWorkflowRepositoryContract } from "@core/modules/verification/application/ports/evidence-workflow-repository";
import {
  isVerificationError,
  verificationDatabaseError,
} from "@core/modules/verification/application/verification-errors";
import type { VerificationDatabaseReason } from "@core/modules/verification/application/verification-errors";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  decideEvidenceRecord,
  defineEvidenceRuleRecord,
  readEvidenceDesk,
  readEvidencePreview,
  readEvidenceReview,
  requestEvidenceComplianceRecord,
  submitEvidenceRecord,
} from "./workflow-evidence";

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

export const createPrismaEvidenceWorkflowRepository = () =>
  ({
    decideEvidence: (input) =>
      onDatabase(
        "could_not_decide_the_request",
        async (db) =>
          await decideEvidenceRecord(db, input.actor, input.input, input.now)
      ),
    defineEvidenceRule: (input) =>
      onDatabase(
        "could_not_complete_the_action",
        async (db) =>
          await defineEvidenceRuleRecord(
            db,
            input.actor,
            input.input,
            input.now
          )
      ),
    evidenceDesk: (input) =>
      onDatabase(
        "could_not_read_the_requests",
        async (db) => await readEvidenceDesk(db, input.actor, input.now)
      ),
    evidencePreview: (input) =>
      onDatabase(
        "could_not_read_the_evidence_file",
        async (db) =>
          await readEvidencePreview(
            db,
            input.actor,
            input.reference,
            input.revision,
            input.now
          )
      ),
    evidenceReview: (input) =>
      onDatabase(
        "could_not_read_the_request",
        async (db) =>
          await readEvidenceReview(db, input.actor, input.reference, input.now)
      ),
    requestEvidenceCompliance: (input) =>
      onDatabase(
        "could_not_complete_the_action",
        async (db) =>
          await requestEvidenceComplianceRecord(db, input.actor, input.input)
      ),
    submitEvidence: (input) =>
      onDatabase(
        "could_not_submit_the_evidence",
        async (db) =>
          await submitEvidenceRecord(db, input.actor, input.input, input.now)
      ),
  }) satisfies EvidenceWorkflowRepositoryContract;
