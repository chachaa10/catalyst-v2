import { generateTemporaryPassword } from "@catalyst-v2/auth/password-policy";
import type {
  StudentAccountBatch,
  StudentAccountCandidate,
  StudentAccountSkipped,
} from "@core/modules/students/domain/students";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { studentValidationError } from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";

export const createStudentAccounts = Effect.fn(
  "students.createStudentAccounts"
)(function* createStudentAccounts(input: {
  actor: Actor;
  profileIds: string[];
}) {
  yield* authorizeStudent({
    action: "create",
    actor: input.actor,
    resource: "account",
    targetType: "account",
  });

  const profileIds = [
    ...new Set(input.profileIds.map((id) => id.trim()).filter(Boolean)),
  ];

  if (profileIds.length === 0) {
    return yield* studentValidationError("select_at_least_one_student");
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

  yield* inStudentTransaction(
    "could_not_create_the_accounts",
    Effect.gen(function* createAccountsTransaction() {
      const outcome = yield* repository.createAccounts({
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

      yield* recordStudentAudits(
        outcome.auditEvents,
        "could_not_create_the_accounts"
      );
    })
  );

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
