import { Layer } from "effect";

import { AuthorityCompanyWorkflow } from "./application/ports/authority-company-workflow";
import { OrganizationsRepository } from "./application/ports/organizations-repository";
import { createPrismaAuthorityCompanyWorkflow } from "./persistence/prisma-authority-company-workflow";
import { createPrismaOrganizationsRepository } from "./persistence/prisma-organizations-repository";

export const OrganizationsLayer = Layer.mergeAll(
  Layer.succeed(
    OrganizationsRepository,
    OrganizationsRepository.of(createPrismaOrganizationsRepository())
  ),
  Layer.succeed(
    AuthorityCompanyWorkflow,
    AuthorityCompanyWorkflow.of(createPrismaAuthorityCompanyWorkflow())
  )
);
