import { createHash, randomBytes } from "node:crypto";

import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  conflictError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import {
  activeAdminCap,
  invitationTtlHours,
  isStaffRole,
  reasonMaxLength,
  reasonMinLength,
} from "../domain/staff";
import type { StaffRole } from "../domain/staff";
import { authorize } from "./authorize";
import { IdentityRepository } from "./ports/identity-repository";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const reasonError = "The reason is needed. Use 10 characters or more.";

const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** The link token leaves the module once. The row keeps only the hash. */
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

/** Invite one staff account. The link holds no password. */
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
      return yield* validationError("Enter a valid email.");
    }
    if (name.length < 2) {
      return yield* validationError("Enter the name.");
    }
    if (!isStaffRole(input.role)) {
      return yield* validationError(
        "Choose an adviser, auditor, or admin role."
      );
    }
    if (input.role === "admin") {
      const admins = yield* repository.countActiveAdmins();
      if (admins >= activeAdminCap) {
        return yield* conflictError("Two active admins already exist.");
      }
    }
    if (yield* repository.hasUserWithEmail(email)) {
      return yield* conflictError("An account with this email already exists.");
    }
    if (yield* repository.hasPendingInvitation(email)) {
      return yield* conflictError(
        "An invitation for this email already waits."
      );
    }

    const { token, tokenHash } = invitationToken();
    const expiresAt = new Date(
      Date.now() + invitationTtlHours * 60 * 60 * 1000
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

/** Deactivate one account. The reason is kept on the audit row. */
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
      return yield* validationError(reasonError);
    }
    if (reason.length > reasonMaxLength) {
      return yield* validationError(
        `Keep the reason to ${reasonMaxLength} characters.`
      );
    }
    if (input.actor.userId === input.userId) {
      return yield* validationError("You cannot change your own account.");
    }

    const repository = yield* IdentityRepository;
    const account = yield* repository.getStaffAccount(input.userId);
    if (!account) {
      return yield* notFoundError("Account not found.");
    }
    if (account.deactivatedAt) {
      return yield* conflictError("This account is already deactivated.");
    }
    if (account.roles.includes("admin")) {
      const admins = yield* repository.countActiveAdmins();
      if (admins <= 1) {
        return yield* conflictError(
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

/** Reactivate one account. The account signs in again. */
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
      return yield* notFoundError("Account not found.");
    }
    if (!account.deactivatedAt) {
      return yield* conflictError("This account is already active.");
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
