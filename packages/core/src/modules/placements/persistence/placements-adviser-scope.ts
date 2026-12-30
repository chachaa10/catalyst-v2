import type { Prisma } from "@catalyst-v2/db/generated";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { Result } from "effect";

import { placementAdviserScopeAssignmentSchema } from "./placements-row-schemas";

type AdviserScopeClient = Pick<DatabaseClient, "adviserAssignment">;

export interface AdviserPlacementScope {
  readonly programId: bigint;
  readonly sectionId: bigint | null;
  readonly termId: bigint;
}

export const activeAdviserPlacementScopes = async (
  client: AdviserScopeClient,
  adviserId: bigint
) => {
  const rows = await client.adviserAssignment.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      programId: true,
      section: { select: { programId: true, termId: true } },
      sectionId: true,
      termId: true,
    },
    where: { adviserId, revokedAt: null, status: "active" },
  });

  return Result.all(
    rows.map((row) =>
      decodeRowResult(placementAdviserScopeAssignmentSchema, row)
    )
  ).pipe(
    Result.map((decoded) =>
      decoded.flatMap((row) => {
        const programId = row.programId ?? row.section?.programId ?? null;

        return programId === null
          ? []
          : [
              {
                programId,
                sectionId: row.sectionId,
                termId: row.termId,
              },
            ];
      })
    )
  );
};

const placementTermWhere = (termId: bigint) =>
  ({
    OR: [
      { enrollment: { is: { termId } } },
      { enrollmentId: null, section: { is: { termId } } },
    ],
  }) satisfies Prisma.PlacementWhereInput;

export const placementScopeWheres = (
  scopes: readonly AdviserPlacementScope[]
) =>
  scopes.map((scope) => {
    const where: Prisma.PlacementWhereInput = {
      ...placementTermWhere(scope.termId),
      programId: scope.programId,
    };

    if (scope.sectionId !== null) {
      where.sectionId = scope.sectionId;
    }

    return where;
  });

export const adviserPlacementWhere = async (
  client: AdviserScopeClient,
  adviserId: bigint
) => {
  const scopesResult = await activeAdviserPlacementScopes(client, adviserId);

  return scopesResult.pipe(
    Result.map((scopes) => {
      const where =
        scopes.length === 0
          ? { id: -1n }
          : { adviserId, OR: placementScopeWheres(scopes) };

      return where satisfies Prisma.PlacementWhereInput;
    })
  );
};

export const placementTermIdOf = (placement: {
  readonly enrollment: { readonly termId: bigint } | null;
  readonly section: { readonly termId: bigint } | null;
}) => placement.enrollment?.termId ?? placement.section?.termId ?? null;

export const adviserCoversPlacement = async (
  client: AdviserScopeClient,
  input: {
    adviserId: bigint;
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  if (input.termId === null) {
    return Result.succeed(false);
  }

  const { termId } = input;

  const scopesResult = await activeAdviserPlacementScopes(
    client,
    input.adviserId
  );

  return scopesResult.pipe(
    Result.map((scopes) =>
      scopes.some(
        (scope) =>
          scope.programId === input.programId &&
          scope.termId === termId &&
          (scope.sectionId === null ||
            (input.sectionId !== null && scope.sectionId === input.sectionId))
      )
    )
  );
};

export const adviserAnnouncementWhere = async (
  client: AdviserScopeClient,
  adviserId: bigint
) => {
  const scopesResult = await activeAdviserPlacementScopes(client, adviserId);

  return scopesResult.pipe(
    Result.map((scopes) => {
      const where =
        scopes.length === 0
          ? { id: -1n }
          : {
              authorId: adviserId,
              OR: scopes.map((scope) => {
                const entry: Prisma.AnnouncementWhereInput = {
                  programId: scope.programId,
                  termId: scope.termId,
                };

                if (scope.sectionId !== null) {
                  entry.sectionId = scope.sectionId;
                }

                return entry;
              }),
            };

      return where satisfies Prisma.AnnouncementWhereInput;
    })
  );
};

export const adviserCoversAnnouncement = async (
  client: AdviserScopeClient,
  input: {
    adviserId: bigint;
    programId: bigint | null;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  if (input.programId === null || input.termId === null) {
    return Result.succeed(false);
  }

  const { programId, termId } = input;

  const scopesResult = await activeAdviserPlacementScopes(
    client,
    input.adviserId
  );

  return scopesResult.pipe(
    Result.map((scopes) =>
      scopes.some((scope) => {
        if (scope.programId !== programId || scope.termId !== termId) {
          return false;
        }

        if (input.sectionId === null) {
          return scope.sectionId === null;
        }

        return scope.sectionId === null || scope.sectionId === input.sectionId;
      })
    )
  );
};
