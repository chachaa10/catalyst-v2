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
import {
  conflictError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { DateTime, Effect } from "effect";

import { authorize } from "./authorize";
import { IdentityRepository } from "./ports/identity-repository";

const failWith = <E>(make: (message: string) => E, message: string) =>
  Effect.fail({ message }).pipe(Effect.mapError(() => make(message)));

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const reasonError = "The reason is needed. Use 10 characters or more.";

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
      return yield* failWith(validationError, "Enter a valid email.");
    }

    if (name.length < 2) {
      return yield* failWith(validationError, "Enter the name.");
    }

    if (!isStaffRole(input.role)) {
      return yield* failWith(
        validationError,
        "Choose an adviser, company manager, or admin role."
      );
    }

    if (input.role === "admin") {
      const admins = yield* repository.countActiveAdmins;

      if (admins >= activeAdminCap) {
        return yield* failWith(
          conflictError,
          "Two active admins already exist."
        );
      }
    }

    if (yield* repository.hasUserWithEmail(email)) {
      return yield* failWith(
        conflictError,
        "An account with this email already exists."
      );
    }

    if (yield* repository.hasPendingInvitation(email)) {
      return yield* failWith(
        conflictError,
        "An invitation for this email already waits."
      );
    }

    const { token, tokenHash } = invitationToken();

    const now = yield* DateTime.nowAsDate;

    const expiresAt = DateTime.toDate(
      DateTime.makeUnsafe(now.getTime() + invitationTtlHours * 60 * 60 * 1000)
    );

    const invitation = yield* repository.createInvitation({
      email,
      expiresAt,
      invitedBy: input.actor.userId,
      name,
      role: input.role,
      tokenHash,
    });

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
      return yield* failWith(validationError, reasonError);
    }

    if (reason.length > reasonMaxLength) {
      return yield* failWith(
        validationError,
        `Keep the reason to ${reasonMaxLength} characters.`
      );
    }

    if (input.actor.userId === input.userId) {
      return yield* failWith(
        validationError,
        "You cannot change your own account."
      );
    }

    const repository = yield* IdentityRepository;
    const account = yield* repository.getStaffAccount(input.userId);

    if (!account) {
      return yield* failWith(notFoundError, "Account not found.");
    }

    if (account.deactivatedAt) {
      return yield* failWith(
        conflictError,
        "This account is already deactivated."
      );
    }

    if (account.roles.includes("admin")) {
      const admins = yield* repository.countActiveAdmins;

      if (admins <= 1) {
        return yield* failWith(
          conflictError,
          "You cannot deactivate the last active admin."
        );
      }
    }

    yield* repository.setAccountActive({
      active: false,
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      reason,
      userId: input.userId,
    });

    return { active: false, userId: input.userId };
  }
);

export const reactivateAccount = Effect.fn("identity.reactivateAccount")(
  function* reactivateAccount(input: AccountTargetInput) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "account",
      targetId: input.userId,
      targetType: "account",
    });

    const repository = yield* IdentityRepository;
    const account = yield* repository.getStaffAccount(input.userId);

    if (!account) {
      return yield* failWith(notFoundError, "Account not found.");
    }

    if (!account.deactivatedAt) {
      return yield* failWith(conflictError, "This account is already active.");
    }

    yield* repository.setAccountActive({
      active: true,
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      reason: null,
      userId: input.userId,
    });

    return { active: true, userId: input.userId };
  }
);
