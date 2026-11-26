import type { Database } from "@catalyst-v2/db";
import { ORPCError, os } from "@orpc/server";
import type { RouterClient } from "@orpc/server";
import { Effect, ManagedRuntime } from "effect";

import { createAppLayer } from "../../layers";
import type { AppServices } from "../../layers";
import {
  getPosting,
  listPostings,
} from "../../modules/internships/internships.public";
import { readOjtAggregate } from "../../modules/reporting/reporting.public";
import type { AppError } from "../../shared/errors";
import type { Context } from "./context";

export const o = os.$context<Context>();

export const publicProcedure = o;

const requireActor = o.middleware(({ context, next }) => {
  if (!context.actor) {
    throw new ORPCError("UNAUTHORIZED");
  }

  return next({
    context: {
      actor: context.actor,
      session: context.session,
    },
  });
});

export const protectedProcedure = publicProcedure.use(requireActor);

const statusFor = (error: AppError) => {
  if (error.code === "FORBIDDEN") {
    return "FORBIDDEN" as const;
  }
  if (error.code === "NOT_FOUND") {
    return "NOT_FOUND" as const;
  }
  if (error.code === "UNAUTHORIZED") {
    return "UNAUTHORIZED" as const;
  }
  if (error.code === "CONFLICT") {
    return "CONFLICT" as const;
  }
  if (error.code === "VALIDATION") {
    return "BAD_REQUEST" as const;
  }
  return "INTERNAL_SERVER_ERROR" as const;
};

/**
 * One bridge for the oRPC adapter.
 * The adapter runs the same use case that a form action runs, so there is no
 * second business path.
 */
const runUseCase = async <A>(
  db: Database,
  effect: Effect.Effect<A, AppError, AppServices>
): Promise<A> => {
  const runtime = ManagedRuntime.make(createAppLayer(db));
  const result = await runtime.runPromise(
    effect.pipe(
      Effect.match({
        onFailure: (error) => ({ error, ok: false as const }),
        onSuccess: (value) => ({ ok: true as const, value }),
      })
    )
  );
  await runtime.dispose();
  if (!result.ok) {
    throw new ORPCError(statusFor(result.error), {
      message: result.error.message,
    });
  }
  return result.value;
};

export const appRouter = {
  healthCheck: publicProcedure.handler(() => "OK"),
  postings: {
    /** The same read that the posting screen uses, scoped to the actor role. */
    list: protectedProcedure.handler(({ context }) =>
      runUseCase(context.db, listPostings({ actor: context.actor, search: "" }))
    ),
    read: protectedProcedure.handler(({ context, input }) =>
      runUseCase(
        context.db,
        getPosting({
          actor: context.actor,
          postingId: (input as { postingId: string }).postingId,
        })
      )
    ),
  },
  reports: {
    /** The Admin totals. The use case denies every other role. */
    ojtAggregate: protectedProcedure.handler(({ context }) =>
      runUseCase(context.db, readOjtAggregate({ actor: context.actor }))
    ),
  },
};

export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<AppRouter>;
