import { Layer } from "effect";

import { RequestsRepository } from "./application/ports/requests-repository";
import { createPrismaRequestsRepository } from "./persistence/prisma-requests-repository";

export const RequestsLayer = Layer.succeed(
  RequestsRepository,
  RequestsRepository.of(createPrismaRequestsRepository())
);
