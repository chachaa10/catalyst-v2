import { AuditRepository } from "@core/modules/audit/audit.public";
import {
  DenialAuditWriter,
  IdentityRepository,
} from "@core/modules/identity/identity.public";
import { NoticeOutboxRepository } from "@core/modules/notifications/notifications.public";
import {
  WorkRecordsRepository,
  readWorkCreditSummary,
  reconcilePlacementCreditRelease,
} from "@core/modules/ojt-records/ojt-records.public";
import { requirementsDatabaseError } from "@core/modules/requirements/application/requirements-errors";
import { DatabaseService } from "@core/shared/database";
import { TransactionService } from "@core/shared/transaction";
import { Effect, Layer, Option } from "effect";

import { PlacementCreditReader } from "./application/ports/placement-credit-reader";
import { PlacementCreditRelease } from "./application/ports/placement-credit-release";
import { StudentRequirementsRepository } from "./application/ports/requirements-repository";
import { createPrismaRequirementsRepository } from "./persistence/prisma-requirements-repository";

const provideDependencies = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    | AuditRepository
    | DatabaseService
    | DenialAuditWriter
    | IdentityRepository
    | NoticeOutboxRepository
    | StudentRequirementsRepository
    | TransactionService
    | WorkRecordsRepository
  >
) =>
  Effect.gen(function* provideDependenciesEffect() {
    const audit = yield* Effect.serviceOption(AuditRepository);
    const database = yield* Effect.serviceOption(DatabaseService);
    const denialWriter = yield* Effect.serviceOption(DenialAuditWriter);
    const identity = yield* Effect.serviceOption(IdentityRepository);
    const notices = yield* Effect.serviceOption(NoticeOutboxRepository);

    const requirements = yield* Effect.serviceOption(
      StudentRequirementsRepository
    );

    const transaction = yield* Effect.serviceOption(TransactionService);
    const workRecords = yield* Effect.serviceOption(WorkRecordsRepository);

    if (
      Option.isNone(audit) ||
      Option.isNone(database) ||
      Option.isNone(denialWriter) ||
      Option.isNone(identity) ||
      Option.isNone(notices) ||
      Option.isNone(requirements) ||
      Option.isNone(transaction) ||
      Option.isNone(workRecords)
    ) {
      return yield* Effect.die("Requirements credit services unavailable");
    }

    return yield* effect.pipe(
      Effect.provideService(AuditRepository, audit.value),
      Effect.provideService(DatabaseService, database.value),
      Effect.provideService(DenialAuditWriter, denialWriter.value),
      Effect.provideService(IdentityRepository, identity.value),
      Effect.provideService(NoticeOutboxRepository, notices.value),
      Effect.provideService(StudentRequirementsRepository, requirements.value),
      Effect.provideService(TransactionService, transaction.value),
      Effect.provideService(WorkRecordsRepository, workRecords.value)
    );
  });

const RequirementsRepositoryLive = Layer.succeed(
  StudentRequirementsRepository,
  StudentRequirementsRepository.of(createPrismaRequirementsRepository())
);

const PlacementCreditReaderLive = Layer.succeed(
  PlacementCreditReader,
  PlacementCreditReader.of({
    readSummary: (input) =>
      provideDependencies(
        readWorkCreditSummary({
          actor: input.actor,
          placementId: input.placementId,
        }).pipe(
          Effect.map((summary) => ({
            officialMinutes: summary.officialMinutes,
            pefUnlocked: summary.pefUnlocked,
          })),
          Effect.mapError((cause) =>
            requirementsDatabaseError("read_requirements", cause)
          )
        )
      ),
  })
);

const PlacementCreditReleaseLive = Layer.succeed(
  PlacementCreditRelease,
  PlacementCreditRelease.of({
    reconcile: (input) =>
      provideDependencies(
        reconcilePlacementCreditRelease({
          actor: input.actor,
          placementId: input.placementId,
        }).pipe(
          Effect.asVoid,
          Effect.mapError((cause) =>
            requirementsDatabaseError("submit_requirement", cause)
          )
        )
      ),
  })
);

export const RequirementsLayer = Layer.mergeAll(
  RequirementsRepositoryLive,
  PlacementCreditReaderLive,
  PlacementCreditReleaseLive
);
