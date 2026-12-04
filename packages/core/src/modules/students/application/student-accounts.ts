import { generateTemporaryPassword } from "@catalyst-v2/auth/password-policy";
import { authorize } from "@core/modules/identity/identity.public";
import type {
  StudentAccountBatch,
  StudentAccountCandidate,
  StudentAccountSkipped,
} from "@core/modules/students/domain/students";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";

const fail = (error: AppError) => Effect.fail(error);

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
    return yield* fail(validationError("Select at least one student."));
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
    } else if (
      candidate.email !== null &&
      candidate.email !== undefined &&
      candidate.email.length > 0
    ) {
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
