import { createExternalRegistrationServiceWith } from "./application/external-registration";
import { createPrismaExternalRegistrationRepository } from "./persistence/prisma-external-registration-repository";

export const createExternalRegistrationService = () =>
  createExternalRegistrationServiceWith(
    createPrismaExternalRegistrationRepository()
  );
