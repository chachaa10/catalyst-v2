import { randomBytes } from "node:crypto";

import {
  deploymentActionOf,
  deploymentAuditAction,
  deploymentRequestSchema,
} from "@core/modules/identity/domain/deployment-admin";
import type { DeploymentRequest } from "@core/modules/identity/domain/deployment-admin";
import { Data, Effect, Schema } from "effect";

import { IdentityRepository } from "./ports/identity-repository";
import { inIdentityAdminLimitTransaction } from "./transaction";

export class DeploymentFailed extends Data.TaggedError("DeploymentFailed")<{
  message: string;
}> {}

export type DeployAdminInput = Partial<
  Record<keyof DeploymentRequest, string | undefined>
>;

const invalidCredentials = () =>
  new DeploymentFailed({
    message: "Invalid Admin deployment credentials.",
  });

const deploymentFailed = () =>
  new DeploymentFailed({
    message: "Admin deployment failed. Check the target and account ownership.",
  });

const conflict = () =>
  new DeploymentFailed({
    message:
      "Resolve conflicting administrators or supply the current Admin and school authorization.",
  });

const newAdminSlug = () => randomBytes(16).toString("base64url");

export const deployAdmin = Effect.fn("identity.deployAdmin")(
  function* deployAdmin(raw: DeployAdminInput) {
    const input = yield* Schema.decodeUnknownEffect(deploymentRequestSchema)(
      raw
    ).pipe(Effect.mapError(invalidCredentials));

    const email = input.email.toLowerCase();
    const repository = yield* IdentityRepository;

    const result = yield* inIdentityAdminLimitTransaction(
      "could_not_change_the_account",
      Effect.gen(function* deployAdminTransaction() {
        const admins = yield* repository.findAdminsForDeployment;
        const action = deploymentActionOf(input, admins);
        const [current] = admins;

        if (action === "reject") {
          return null;
        }

        if (action === "reuse" && current) {
          return { email, id: current.id, slug: current.slug };
        }

        if (current) {
          yield* repository.deactivateAdminForDeployment({
            adminId: current.id,
            reason: "Admin handover",
          });
        }

        const successor = yield* repository.createDeploymentAdmin({
          email,
          givenName: input.givenName,
          institutionId: current?.institutionId ?? null,
          name: [input.givenName, input.surname].join(" "),
          passwordHash: input.passwordHash,
          slug: newAdminSlug(),
          surname: input.surname,
        });

        yield* repository.recordDeploymentAudit({
          action: deploymentAuditAction(action),
          entityId: successor.id,
          newAdminSlug: successor.slug,
          previousAdminSlug: current?.slug ?? null,
          reason: input.authorization ?? null,
        });

        return {
          email: successor.email,
          id: successor.id,
          slug: successor.slug,
        };
      })
    ).pipe(Effect.mapError(deploymentFailed));

    if (result === null) {
      return yield* conflict();
    }

    return result;
  }
);
