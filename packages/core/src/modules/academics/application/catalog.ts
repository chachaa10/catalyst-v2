import { PRACTICUM_COURSES, PROGRAMS } from "@core/modules/academics/catalog";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";

export const getCatalog = Effect.fn("academics.getCatalog")(
  function* getCatalog(input: { actor: Actor }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "course",
      targetType: "course",
    });
    const repository = yield* AcademicsRepository;

    const rows = yield* repository.listPrograms.pipe(
      Effect.orElseSucceed(() => [])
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
