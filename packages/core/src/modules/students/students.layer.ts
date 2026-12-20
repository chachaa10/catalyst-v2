import { Layer } from "effect";

import { StudentsRepository } from "./application/ports/students-repository";
import { createPrismaStudentsRepository } from "./persistence/prisma-students-repository";

export const StudentsLayer = Layer.succeed(
  StudentsRepository,
  StudentsRepository.of(createPrismaStudentsRepository())
);
