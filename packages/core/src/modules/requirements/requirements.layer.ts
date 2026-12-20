import { Layer } from "effect";

import { StudentRequirementsRepository } from "./application/ports/requirements-repository";
import { createPrismaRequirementsRepository } from "./persistence/prisma-requirements-repository";

export const RequirementsLayer = Layer.succeed(
  StudentRequirementsRepository,
  StudentRequirementsRepository.of(createPrismaRequirementsRepository())
);
