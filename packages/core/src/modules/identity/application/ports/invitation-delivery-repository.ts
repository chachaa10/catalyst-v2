import type { IdentityError } from "@core/modules/identity/application/identity-errors";
import { Context } from "effect";
import type { Effect } from "effect";

export interface InvitationTokenLease {
  readonly jobId: bigint;
  readonly leaseExpiresAt: Date;
  readonly userId: bigint;
  readonly hash: string;
  readonly email: string;
  readonly expiresAt: Date;
}

export interface InvitationDeliveryRepositoryContract {
  readonly findSubject: (
    email: string
  ) => Effect.Effect<{ subjectId: bigint } | null, IdentityError>;
  readonly findEligibleRecipient: (userId: bigint) => Effect.Effect<
    {
      email: string;
      invitationTokenExpiresAt: Date | null;
      invitationTokenHash: string | null;
    } | null,
    IdentityError
  >;
  readonly storeToken: (input: {
    userId: bigint;
    email: string;
    expiresAt: Date;
    hash: string;
  }) => Effect.Effect<void, IdentityError>;
  readonly clearRefusedToken: (
    input: InvitationTokenLease
  ) => Effect.Effect<void, IdentityError>;
}

export class InvitationDeliveryRepository extends Context.Service<
  InvitationDeliveryRepository,
  InvitationDeliveryRepositoryContract
>()("@core/identity/InvitationDeliveryRepository") {}
