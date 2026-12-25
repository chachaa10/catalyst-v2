import { AuditRepository } from "@core/modules/audit/audit.public";
import {
  identityDatabaseError,
  RepresentativeDeactivationContinuity,
} from "@core/modules/identity/identity.public";
import { NoticeOutboxRepository } from "@core/modules/notifications/notifications.public";
import {
  vacateRepresentative,
  VerificationWorkflowRepository,
} from "@core/modules/verification/verification.public";
import { DatabaseService } from "@core/shared/database";
import { TransactionService } from "@core/shared/transaction";
import { Effect, Layer, Option } from "effect";

const provideDependencies = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    | AuditRepository
    | DatabaseService
    | NoticeOutboxRepository
    | TransactionService
    | VerificationWorkflowRepository
  >
) =>
  Effect.gen(function* provideDependenciesEffect() {
    const audit = yield* Effect.serviceOption(AuditRepository);
    const database = yield* Effect.serviceOption(DatabaseService);
    const notice = yield* Effect.serviceOption(NoticeOutboxRepository);
    const transaction = yield* Effect.serviceOption(TransactionService);

    const workflow = yield* Effect.serviceOption(
      VerificationWorkflowRepository
    );

    if (
      Option.isNone(audit) ||
      Option.isNone(database) ||
      Option.isNone(notice) ||
      Option.isNone(transaction) ||
      Option.isNone(workflow)
    ) {
      return yield* Effect.die("Verification services unavailable");
    }

    return yield* effect.pipe(
      Effect.provideService(AuditRepository, audit.value),
      Effect.provideService(DatabaseService, database.value),
      Effect.provideService(NoticeOutboxRepository, notice.value),
      Effect.provideService(TransactionService, transaction.value),
      Effect.provideService(VerificationWorkflowRepository, workflow.value)
    );
  });

export const RepresentativeDeactivationContinuityLive = Layer.succeed(
  RepresentativeDeactivationContinuity,
  RepresentativeDeactivationContinuity.of({
    vacateFor: (input) =>
      provideDependencies(vacateRepresentative(input)).pipe(
        Effect.mapError((cause) =>
          identityDatabaseError("could_not_change_the_account", cause)
        )
      ),
  })
);
