import { generateTemporaryPassword } from "@catalyst-v2/auth/password-policy";
import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type {
  StudentAccountBatch,
  StudentAccountCandidate,
  StudentAccountSkipped,
} from "../domain/students";
import { StudentsRepository } from "./ports/students-repository";

/**
 * Create one account for each selected student.
 * The password is generated here and leaves once, in the email.
 * The first sign-in must change it.
 */
export const createStudentAccounts = Effect.fn(
  "students.createStudentAccounts"
)(function* createStudentAccounts(input: {
  actor: Actor;
  profileIds: string[];
}) {
  yield* authorize({
    action: "create",
    actor: input.actor,
    resource: "account",
    targetType: "account",
  });

  const profileIds = [
    ...new Set(input.profileIds.map((id) => id.trim()).filter(Boolean)),
  ];
  if (profileIds.length === 0) {
    return yield* validationError("Select at least one student.");
  }

  const repository = yield* StudentsRepository;
  const candidates = yield* repository.selectAccountCandidates(profileIds);
  const skipped: StudentAccountSkipped[] = [];
  const ready: StudentAccountCandidate[] = [];
  for (const candidate of candidates) {
    if (candidate.hasAccount) {
      skipped.push({
        profileId: candidate.profileId,
        reason: "The account already exists.",
        studentId: candidate.studentId,
      });
    } else if (candidate.email) {
      ready.push(candidate);
    } else {
      skipped.push({
        profileId: candidate.profileId,
        reason: "The student holds no email.",
        studentId: candidate.studentId,
      });
    }
  }

  if (ready.length === 0) {
    return { created: [], skipped } satisfies StudentAccountBatch;
  }

  const passwords = new Map(
    ready.map((candidate) => [candidate.profileId, generateTemporaryPassword()])
  );
  yield* repository.createAccounts({
    accounts: ready.map((candidate) => ({
      email: (candidate.email ?? "").toLowerCase(),
      name: candidate.name,
      password: passwords.get(candidate.profileId) ?? "",
      profileId: candidate.profileId,
      programId: candidate.programId,
      studentId: candidate.studentId,
    })),
    actorId: input.actor.userId,
    actorRole: input.actor.role,
  });

  return {
    created: ready.map((candidate) => ({
      email: (candidate.email ?? "").toLowerCase(),
      name: candidate.name,
      password: passwords.get(candidate.profileId) ?? "",
      profileId: candidate.profileId,
      studentId: candidate.studentId,
    })),
    skipped,
  } satisfies StudentAccountBatch;
});
