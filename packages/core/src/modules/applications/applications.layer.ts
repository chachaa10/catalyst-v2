import { Layer } from "effect";

import { ApplicationsRepository } from "./application/ports/applications-repository";
import { createPrismaApplicationsRepository } from "./persistence/prisma-applications-repository";

export const ApplicationsLayer = Layer.succeed(
  ApplicationsRepository,
  ApplicationsRepository.of(createPrismaApplicationsRepository())
);
