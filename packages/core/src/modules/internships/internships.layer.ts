import { Layer } from "effect";

import { InternshipsRepository } from "./application/ports/internships-repository";
import { createPrismaInternshipsRepository } from "./persistence/prisma-internships-repository";

export const InternshipsLayer = Layer.succeed(
  InternshipsRepository,
  InternshipsRepository.of(createPrismaInternshipsRepository())
);
