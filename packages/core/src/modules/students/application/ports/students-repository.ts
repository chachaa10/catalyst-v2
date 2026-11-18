import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";

/**
 * The students module owns this data access.
 * A use case calls the port. The persistence layer implements it.
 */
export interface StudentsRepositoryShape {
  readonly ping: () => Effect.Effect<string, AppError>;
}

export class StudentsRepository extends Context.Service<
  StudentsRepository,
  StudentsRepositoryShape
>()("catalyst-v2/students/StudentsRepository") {}
