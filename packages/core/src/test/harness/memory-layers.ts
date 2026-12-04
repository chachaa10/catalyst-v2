import type { AuditInput } from "@core/modules/audit/domain/audit";
import { DenialAuditWriter } from "@core/modules/identity/application/ports/denial-audit-writer";
import { IdentityRepository } from "@core/modules/identity/application/ports/identity-repository";
import {
  defaultGrantsFor,
  isPermissionAction,
  isPermissionResource,
} from "@core/modules/identity/domain/permissions";
import { OjtTemplateRepository } from "@core/modules/placements/application/ports/ojt-template-repository";
import { PlacementReadsRepository } from "@core/modules/placements/application/ports/placement-reads-repository";
import type { Role } from "@core/shared/roles";
import { Effect, Layer, ManagedRuntime } from "effect";

type IdentityRepositoryContract = typeof IdentityRepository.Service;

type OjtTemplateRepositoryContract = typeof OjtTemplateRepository.Service;

type PlacementReadsRepositoryContract = typeof PlacementReadsRepository.Service;

export interface MemoryReads {
  readonly denials: AuditInput[];
  readonly reads: Partial<PlacementReadsRepositoryContract>;
  readonly templates: Partial<OjtTemplateRepositoryContract>;
}

const missingEffect = Effect.die(
  "The memory layer has no implementation for this method."
);

const missingMethod = () => missingEffect;

const missingReads: PlacementReadsRepositoryContract = {
  listAdviserPlacements: missingMethod,
  listAdviserSectionContexts: missingMethod,
  listAdviserQueue: missingMethod,
  listNarrativeHistory: missingMethod,
  listStudentSectionContexts: missingMethod,
  listWarWeeks: missingMethod,
  listWarSubmissions: missingMethod,
  readStudentPlacement: missingMethod,
  readWarWeek: missingMethod,
};

const missingTemplates: OjtTemplateRepositoryContract = {
  findCurrentTemplate: missingMethod,
  listCurrentTemplates: missingMethod,
  publishTemplate: missingMethod,
  scopedSectionCourseIds: missingMethod,
};

const missingIdentity: IdentityRepositoryContract = {
  findActiveByUser: missingMethod,
  findActiveGrant: missingMethod,
  userExists: missingMethod,
  createAssignment: missingMethod,
  grantsForRole: missingMethod,
  listGrants: missingEffect,
  saveGrants: missingMethod,
  publishGrants: missingMethod,
  listStaff: missingMethod,
  getStaffAccount: missingMethod,
  countActiveAdmins: missingEffect,
  hasUserWithEmail: missingMethod,
  hasPendingInvitation: missingMethod,
  createInvitation: missingMethod,
  setAccountActive: missingMethod,
};

export const makeMemoryReads = (input: {
  reads?: Partial<PlacementReadsRepositoryContract>;
  templates?: Partial<OjtTemplateRepositoryContract>;
}) => {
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
      PlacementReadsRepository.of({ ...missingReads, ...memory.reads })
    ),
    Layer.succeed(
      OjtTemplateRepository,
      OjtTemplateRepository.of({ ...missingTemplates, ...memory.templates })
    ),
    Layer.succeed(
      IdentityRepository,
      IdentityRepository.of({
        ...missingIdentity,
        grantsForRole: (role: Role) =>
          Effect.succeed(
            defaultGrantsFor(role).flatMap((grant) => {
              const parts = grant.split(":");
              const resource = parts[0] ?? "";
              const action = parts[1] ?? "";

              if (
                !isPermissionResource(resource) ||
                !isPermissionAction(action)
              ) {
                return [];
              }

              return [{ action, allowed: true, resource, role }];
            })
          ),
      })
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
  readonly run: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>;
}

const isRuntimeReady = <A, E, R>(
  _effect: Effect.Effect<A, E, R>
): _effect is Effect.Effect<A, E> => true;

export const runWithMemory = async <A, E, R>(
  memory: MemoryReads,
  effect: Effect.Effect<A, E, R>
) => {
  const runtime = ManagedRuntime.make(memoryLayer(memory));

  if (!isRuntimeReady(effect)) {
    throw new Error("The memory effect still needs services.");
  }

  try {
    return await runtime.runPromise(effect);
  } finally {
    await runtime.dispose();
  }
};
