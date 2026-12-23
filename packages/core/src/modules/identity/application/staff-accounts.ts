import {
  activeAdminCap,
  isStaffRole,
  reasonMaxLength,
  reasonMinLength,
} from "@core/modules/identity/domain/staff";
import type { StaffRole } from "@core/modules/identity/domain/staff";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { withActiveDatabase } from "@core/shared/transaction";
import { Data, Effect } from "effect";

import { authorize } from "./authorize";
import {
  identityConflictError,
  identityDatabaseError,
  identityNotFoundError,
  identityValidationError,
} from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { IdentityRepository } from "./ports/identity-repository";
import { inIdentityAdminLimitTransaction } from "./transaction";

class AdviserDeactivationBlockedError extends Data.TaggedError(
  "AdviserDeactivationBlockedError"
)<{
  readonly code: "CONFLICT";
  readonly message: string;
}> {}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export interface InviteStaffInput {
  releaseAt?: Date | undefined;
  actor: Actor;
  email: string;
  name: string;
  requestId?: string | null;
  role: StaffRole;
}

export const inviteStaff = Effect.fn("identity.inviteStaff")(
  function* inviteStaff(input: InviteStaffInput) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      requestId: input.requestId ?? null,
      resource: "invitation",
      targetType: "invitation",
    });

    const repository = yield* IdentityRepository;
    const email = normalizeEmail(input.email);
    const name = input.name.trim();

    if (!emailPattern.test(email)) {
      return yield* identityValidationError("enter_a_valid_email");
    }

    if (name.length < 2) {
      return yield* identityValidationError("enter_the_name");
    }

    if (!isStaffRole(input.role) || input.role === "admin") {
      return yield* identityValidationError("choose_an_invitation_role");
    }

    const invitation = yield* inIdentityAdminLimitTransaction(
      "could_not_create_the_invitation",
      Effect.gen(function* createInvitationTransaction() {
        if (yield* repository.hasUserWithEmail(email)) {
          return yield* identityConflictError(
            "an_account_with_this_email_already_exists"
          );
        }

        if (yield* repository.hasPendingInvitation(email)) {
          return yield* identityConflictError(
            "an_invitation_for_this_email_already_waits"
          );
        }

        const outcome = yield* repository.createInvitation({
          email,
          releaseAt: input.releaseAt ?? null,
          invitedBy: input.actor.userId,
          name,
          role: input.role,
        });

        yield* recordIdentityAudits(
          outcome.auditEvents,
          "could_not_create_the_invitation"
        );

        return outcome.invitation;
      })
    );

    return invitation;
  }
);

export interface ListStaffAccountsInput {
  actor: Actor;
  role?: StaffRole | null;
}

export const listStaffAccounts = Effect.fn("identity.listStaffAccounts")(
  function* listStaffAccounts(input: ListStaffAccountsInput) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "account",
      targetType: "account",
    });
    const repository = yield* IdentityRepository;

    return yield* repository.listStaff(input.role ?? null);
  }
);

export interface AccountTargetInput {
  actor: Actor;
  userId: string;
}

export const deactivateAccount = Effect.fn("identity.deactivateAccount")(
  function* deactivateAccount(input: AccountTargetInput & { reason: string }) {
    yield* authorize({
      action: "deactivate",
      actor: input.actor,
      resource: "account",
      targetId: input.userId,
      targetType: "account",
    });

    const reason = input.reason.trim();

    if (reason.length < reasonMinLength) {
      return yield* identityValidationError(
        "the_reason_is_needed_use_10_characters_or_more"
      );
    }

    if (reason.length > reasonMaxLength) {
      return yield* identityValidationError(
        "keep_the_reason_to_500_characters"
      );
    }

    if (input.actor.userId === input.userId) {
      return yield* identityValidationError(
        "you_cannot_change_your_own_account"
      );
    }

    const repository = yield* IdentityRepository;
    const account = yield* repository.getStaffAccount(input.userId);

    if (!account) {
      return yield* identityNotFoundError("account_not_found");
    }

    if (account.deactivatedAt) {
      return yield* identityConflictError(
        "this_account_is_already_deactivated"
      );
    }

    if (account.roles.includes("adviser")) {
      const adviserId = toBigIntId(input.userId);

      if (adviserId !== null) {
        const blockers = yield* withActiveDatabase((db) =>
          Effect.tryPromise({
            catch: (cause) =>
              identityDatabaseError("could_not_change_the_account", cause),
            try: async () => {
              const [activeAssignments, unfinishedPlacements] =
                await Promise.all([
                  db.adviserAssignment.count({
                    where: { adviserId, status: "active" },
                  }),
                  db.placement.count({
                    where: {
                      adviserId,
                      status: {
                        in: [
                          "pending_requirements",
                          "pending_deployment",
                          "active",
                          "pending_completion_review",
                        ],
                      },
                    },
                  }),
                ]);

              return { activeAssignments, unfinishedPlacements };
            },
          })
        );

        if (
          blockers.activeAssignments > 0 ||
          blockers.unfinishedPlacements > 0
        ) {
          return yield* new AdviserDeactivationBlockedError({
            code: "CONFLICT",
            message:
              "Assign a replacement adviser and transfer unfinished placements before deactivating this account.",
          });
        }
      }
    }

    return yield* inIdentityAdminLimitTransaction(
      "could_not_change_the_account",
      Effect.gen(function* deactivateAccountTransaction() {
        if (account.roles.includes("admin")) {
          const admins = yield* repository.countActiveAdmins;

          if (admins <= 1) {
            return yield* identityConflictError(
              "you_cannot_deactivate_the_last_active_admin"
            );
          }
        }

        const outcome = yield* repository.setAccountActive({
          active: false,
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          reason,
          userId: input.userId,
        });

        yield* recordIdentityAudits(
          outcome.auditEvents,
          "could_not_change_the_account"
        );

        return { active: false, userId: input.userId };
      })
    );
  }
);

export const reactivateAccount = Effect.fn("identity.reactivateAccount")(
  function* reactivateAccount(input: AccountTargetInput) {
    yield* authorize({
      action: "deactivate",
      actor: input.actor,
      resource: "account",
      targetId: input.userId,
      targetType: "account",
    });

    const repository = yield* IdentityRepository;
    const account = yield* repository.getStaffAccount(input.userId);

    if (!account) {
      return yield* identityNotFoundError("account_not_found");
    }

    if (!account.deactivatedAt) {
      return yield* identityConflictError("this_account_is_already_active");
    }

    return yield* inIdentityAdminLimitTransaction(
      "could_not_change_the_account",
      Effect.gen(function* reactivateAccountTransaction() {
        if (
          account.roles.includes("admin") &&
          (yield* repository.countActiveAdmins) >= activeAdminCap
        ) {
          return yield* identityConflictError("an_active_admin_already_exists");
        }

        const outcome = yield* repository.setAccountActive({
          active: true,
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          reason: null,
          userId: input.userId,
        });

        yield* recordIdentityAudits(
          outcome.auditEvents,
          "could_not_change_the_account"
        );

        return { active: true, userId: input.userId };
      })
    );
  }
);
