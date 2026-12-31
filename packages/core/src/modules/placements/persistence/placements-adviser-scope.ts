import { and, or } from "@catalyst-v2/db";
import type { Condition, ModelAccessor } from "@catalyst-v2/db";
import type { Contract } from "@catalyst-v2/db/generated8";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { Result } from "effect";

import { placementAdviserScopeAssignmentSchema } from "./placements-row-schemas";

type AdviserScopeClient = Pick<DatabaseClient, "orm">;

type PlacementAccessor = ModelAccessor<Contract, "Placement", "public">;

type PlacementPredicate = (x: PlacementAccessor) => Condition<Contract>;

type AnnouncementAccessor = ModelAccessor<Contract, "Announcement", "public">;

type AnnouncementPredicate = (x: AnnouncementAccessor) => Condition<Contract>;

export interface AdviserPlacementScope {
  readonly programId: bigint;
  readonly sectionId: bigint | null;
  readonly termId: bigint;
}

export const activeAdviserPlacementScopes = async (
  client: AdviserScopeClient,
  adviserId: bigint
) => {
  const rows = await client.orm.public.AdviserAssignment.where((x) =>
    and(x.adviserId.eq(adviserId), x.revokedAt.eq(null), x.status.eq("active"))
  )
    .select("programId", "sectionId", "termId")
    .include("section", (s) => s.select("programId", "termId"))
    .orderBy((x) => x.createdAt.asc())
    .all();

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

const placementTermWhere = (termId: bigint) => (x: PlacementAccessor) =>
  or(
    x.enrollment.some((r) => r.termId.eq(termId)),
    and(
      x.enrollmentId.eq(null),
      x.section.some((r) => r.termId.eq(termId))
    )
  );

export const placementScopeWheres: (
  scopes: readonly AdviserPlacementScope[]
) => PlacementPredicate[] = (scopes) =>
  scopes.map((scope) => {
    const termWhere = placementTermWhere(scope.termId);
    const { programId, sectionId } = scope;

    return (x) =>
      and(
        termWhere(x),
        x.programId.eq(programId),
        ...(sectionId === null ? [] : [x.sectionId.eq(sectionId)])
      );
  });

export const adviserPlacementWhere = async (
  client: AdviserScopeClient,
  adviserId: bigint
) => {
  const scopesResult = await activeAdviserPlacementScopes(client, adviserId);

  return scopesResult.pipe(
    Result.map((scopes) => {
      const where: PlacementPredicate =
        scopes.length === 0
          ? (x) => x.id.eq(-1n)
          : (x) =>
              and(
                x.adviserId.eq(adviserId),
                or(...placementScopeWheres(scopes).map((scope) => scope(x)))
              );

      return where;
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
      const where: AnnouncementPredicate =
        scopes.length === 0
          ? (x) => x.id.eq(-1n)
          : (x) =>
              and(
                x.authorId.eq(adviserId),
                or(
                  ...scopes.map((scope) =>
                    and(
                      x.programId.eq(scope.programId),
                      x.termId.eq(scope.termId),
                      ...(scope.sectionId === null
                        ? []
                        : [x.sectionId.eq(scope.sectionId)])
                    )
                  )
                )
              );

      return where;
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
