import type {
  StudentOfferDetail,
  StudentOfferRow,
} from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface StudentOfferPortContract {
  readonly compareStudentOffers: (input: {
    actor: Actor;
    offerIds: string[];
  }) => ApplicationsRepositoryEffect<StudentOfferRow[]>;
  readonly getStudentOfferDetail: (input: {
    actor: Actor;
    offerId: string;
    now: Date;
  }) => ApplicationsRepositoryEffect<StudentOfferDetail>;
  readonly listStudentOffers: (input: {
    actor: Actor;
  }) => ApplicationsRepositoryEffect<StudentOfferRow[]>;
}

export class StudentOfferPort extends Context.Service<
  StudentOfferPort,
  StudentOfferPortContract
>()("catalyst-v2/applications/StudentOfferPort") {}
