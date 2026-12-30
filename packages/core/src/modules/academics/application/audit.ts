import {
  adminAuditFilterDenied,
  isAdminAuditRowVisible,
  sanitizeAdminAuditReason,
} from "@core/modules/audit/audit.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { academicsForbiddenError } from "./academics-errors";
import { authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";

export const listAudit = Effect.fn("academics.listAudit")(
  function* listAudit(input: {
    actor: Actor;
    targetId: string;
    targetType: string;
  }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "audit",
      targetId: input.targetId,
      targetType: input.targetType,
    });
    const admin = input.actor.role === "admin";

    if (admin && adminAuditFilterDenied({ targetType: input.targetType })) {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;
    const rows = yield* repository.auditFor(input.targetType, input.targetId);

    if (!admin) {
      return rows;
    }

    return rows
      .filter((row) => isAdminAuditRowVisible(row))
      .map((row) => ({
        ...row,
        reason: sanitizeAdminAuditReason(row),
      }));
  }
);
