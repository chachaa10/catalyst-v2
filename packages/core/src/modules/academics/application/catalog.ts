import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import { PRACTICUM_COURSES, PROGRAMS } from "../catalog";
import { AcademicsRepository } from "./ports/academics-repository";

export const getCatalog = Effect.fn("academics.getCatalog")(
  function* getCatalog(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "course",
      targetType: "course",
    });
    const repository = yield* AcademicsRepository;
    const rows = yield* repository
      .listPrograms()
      .pipe(
        Effect.orElseSucceed(
          () => [] as { code: string; name: string; ojtStartYear: number }[]
        )
      );
    const programs =
      rows.length > 0
        ? rows.map((row) => ({
            code: row.code,
            name: row.name,
            ojtStartYear: row.ojtStartYear === 3 ? 3 : 4,
          }))
        : PROGRAMS.map((program) => ({ ...program }));
    return {
      courses: PRACTICUM_COURSES.map((course) => ({ ...course })),
      programs,
    };
  }
);
