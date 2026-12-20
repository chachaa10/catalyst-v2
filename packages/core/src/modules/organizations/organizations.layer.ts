import { Layer } from "effect";

import { OrganizationsRepository } from "./application/ports/organizations-repository";
import { createPrismaOrganizationsRepository } from "./persistence/prisma-organizations-repository";

export const OrganizationsLayer = Layer.succeed(
  OrganizationsRepository,
  OrganizationsRepository.of(createPrismaOrganizationsRepository())
);
