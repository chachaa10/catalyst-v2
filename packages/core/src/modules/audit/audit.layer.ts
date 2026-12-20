import { Layer } from "effect";

import { AuditRepository } from "./application/ports/audit-repository";
import { createPrismaAuditRepository } from "./persistence/prisma-audit-repository";

export const AuditLayer = Layer.succeed(
  AuditRepository,
  AuditRepository.of(createPrismaAuditRepository())
);
