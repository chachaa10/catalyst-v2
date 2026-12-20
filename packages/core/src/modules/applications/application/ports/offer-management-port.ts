import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type {
  ExpiredOfferRecord,
  OfferMutationOutcome,
  OfferResponseOutcome,
} from "./applications-ports";
import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface OfferManagementPortContract {
  readonly expireOffers: (input: {
    actorId: string;
    actorRole: string;
    now: Date;
  }) => ApplicationsRepositoryEffect<ExpiredOfferRecord[]>;
  readonly respondOffer: (input: {
    acknowledged?: boolean;
    actor: Actor;
    offerId: string;
    reason?: string | null;
    response: "accept" | "decline";
  }) => ApplicationsRepositoryEffect<OfferResponseOutcome>;
  readonly sendOffer: (input: {
    actor: Actor;
    applicationId: string;
    responseDeadline: Date;
  }) => ApplicationsRepositoryEffect<OfferMutationOutcome>;
  readonly withdrawOffer: (input: {
    actor: Actor;
    offerId: string;
    reason: string;
  }) => ApplicationsRepositoryEffect<OfferMutationOutcome>;
}

export class OfferManagementPort extends Context.Service<
  OfferManagementPort,
  OfferManagementPortContract
>()("catalyst-v2/applications/OfferManagementPort") {}
