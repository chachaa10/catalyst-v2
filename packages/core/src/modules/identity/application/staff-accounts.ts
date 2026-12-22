import { createHash, randomBytes } from "node:crypto";

import {
  activeAdminCap,
  invitationTtlHours,
  isStaffRole,
  reasonMaxLength,
  reasonMinLength,
} from "@core/modules/identity/domain/staff";
import type { StaffRole } from "@core/modules/identity/domain/staff";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { authorize } from "./authorize";
import {
  identityConflictError,
  identityNotFoundError,
  identityValidationError,
} from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { IdentityRepository } from "./ports/identity-repository";
import {
  inIdentityAdminLimitTransaction,
  inIdentityTransaction,
} from "./transaction";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const invitationToken = () => {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  return { token, tokenHash };
};

export interface InviteStaffInput {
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

    if (!isStaffRole(input.role)) {
      return yield* identityValidationError(
        "choose_an_adviser_company_manager_or_admin_role"
      );
    }

    const { token, tokenHash } = invitationToken();

    const now = yield* DateTime.nowAsDate;

    const expiresAt = DateTime.toDate(
      DateTime.makeUnsafe(now.getTime() + invitationTtlHours * 60 * 60 * 1000)
    );

    const invitation = yield* inIdentityAdminLimitTransaction(
      "could_not_create_the_invitation",
      Effect.gen(function* createInvitationTransaction() {
        if (input.role === "admin") {
          const admins = yield* repository.countActiveAdmins;

          if (admins >= activeAdminCap) {
            return yield* identityConflictError(
              "two_active_admins_already_exist"
            );
          }
        }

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
          expiresAt,
          invitedBy: input.actor.userId,
          name,
          role: input.role,
          tokenHash,
        });

        yield* recordIdentityAudits(
          outcome.auditEvents,
          "could_not_create_the_invitation"
        );

        return outcome.invitation;
      })
    );

    return { ...invitation, token };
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

    yield* inIdentityTransaction(
      "could_not_change_the_account",
      Effect.gen(function* reactivateAccountTransaction() {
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
      })
    );

    return { active: true, userId: input.userId };
  }
);
