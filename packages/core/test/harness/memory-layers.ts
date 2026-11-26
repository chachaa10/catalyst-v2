import { Effect, Layer, ManagedRuntime } from "effect";

import type { AuditInput } from "../../src/modules/audit/domain/audit";
import { DenialAuditWriter } from "../../src/modules/identity/application/ports/denial-audit-writer";
import { IdentityRepository } from "../../src/modules/identity/application/ports/identity-repository";
import type { IdentityRepositoryShape } from "../../src/modules/identity/application/ports/identity-repository";
import { defaultGrantsFor } from "../../src/modules/identity/domain/permissions";
import type { OjtTemplateRepositoryShape } from "../../src/modules/placements/application/ports/ojt-template-repository";
import { OjtTemplateRepository } from "../../src/modules/placements/application/ports/ojt-template-repository";
import type { PlacementReadsRepositoryShape } from "../../src/modules/placements/application/ports/placement-reads-repository";
import { PlacementReadsRepository } from "../../src/modules/placements/application/ports/placement-reads-repository";
import type { Role } from "../../src/shared/roles";

/** One read side with no database. Only the methods a test uses are filled. */
export interface MemoryReads {
  readonly denials: AuditInput[];
  readonly reads: Partial<PlacementReadsRepositoryShape>;
  readonly templates: Partial<OjtTemplateRepositoryShape>;
}

/**
 * The use cases need the permission guard, the denial writer, and the two read
 * ports. This layer holds them in memory, so a read test needs no database.
 */
export const makeMemoryReads = (input: {
  reads?: Partial<PlacementReadsRepositoryShape>;
  templates?: Partial<OjtTemplateRepositoryShape>;
}): MemoryReads => {
  const denials: AuditInput[] = [];
  return {
    denials,
    reads: input.reads ?? {},
    templates: input.templates ?? {},
  };
};

export const memoryLayer = (memory: MemoryReads) =>
  Layer.mergeAll(
    Layer.succeed(
      PlacementReadsRepository,
      PlacementReadsRepository.of(memory.reads as PlacementReadsRepositoryShape)
    ),
    Layer.succeed(
      OjtTemplateRepository,
      OjtTemplateRepository.of(memory.templates as OjtTemplateRepositoryShape)
    ),
    Layer.succeed(
      IdentityRepository,
      IdentityRepository.of({
        grantsForRole: (role: Role) =>
          Effect.succeed(
            defaultGrantsFor(role).map((grant) => ({
              action: grant.split(":")[1] as never,
              allowed: true,
              resource: grant.split(":")[0] as never,
              role,
            }))
          ),
      } as unknown as IdentityRepositoryShape)
    ),
    Layer.succeed(
      DenialAuditWriter,
      DenialAuditWriter.of({
        append: (row) =>
          Effect.sync(() => {
            memory.denials.push(row);
          }),
      })
    )
  );

export interface MemoryRun {
  readonly denials: AuditInput[];
  readonly run: <A, E>(effect: Effect.Effect<A, E, never>) => Promise<A>;
}

/**
 * Run one use case against the memory layer.
 * The caller binds the port services, so the effect type stays simple.
 */
export const runWithMemory = <A, E, R>(
  memory: MemoryReads,
  effect: Effect.Effect<A, E, R>
): Promise<A> => {
  const runtime = ManagedRuntime.make(memoryLayer(memory));
  return runtime
    .runPromise(effect as Effect.Effect<A, E, never>)
    .finally(() => runtime.dispose());
};
