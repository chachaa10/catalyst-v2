import { recordSensitiveRead } from "@core/modules/audit/audit.public";
import {
  queueStudentNotice,
  queueTransactionalEmail,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import {
  createCorrectionEmailVerification,
  studentEmailChangeVerificationValue,
} from "@core/modules/students/domain/correction-email";
import { ProfileValidationError } from "@core/modules/students/domain/profile";
import type { ProfileFieldErrorReason } from "@core/modules/students/domain/profile";
import {
  studentIdentityCorrectionFields,
  studentIdentityCorrectionLabels,
} from "@core/modules/students/domain/students";
import type {
  EnrollmentStatus,
  StudentDetail,
  StudentIdentityChange,
} from "@core/modules/students/domain/students";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { studentEnrollmentRuleError } from "./errors/enrollment-rule";
import { graduationProblem } from "./graduation";
import { StudentsRepository } from "./ports/students-repository";
import {
  studentConflictError,
  studentDatabaseError,
  studentNotFoundError,
  studentValidationError,
} from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";
import {
  validateProgramYearReasons,
  validateStudentFieldReasons,
} from "./validation";

const viewerOf = (actor: Actor) => ({
  companyId: actor.scopeType === "company" ? actor.scopeId : null,
  role: actor.role,
  userId: actor.userId,
});

export const listStudents = Effect.fn("students.listStudents")(
  function* listStudents(input: { actor: Actor }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });
    const repository = yield* StudentsRepository;

    return yield* repository.listStudents(viewerOf(input.actor));
  }
);

export const listStudentsPage = Effect.fn("students.listStudentsPage")(
  function* listStudentsPage(input: {
    actor: Actor;
    page: number;
    search: string;
    size: number;
  }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });
    const repository = yield* StudentsRepository;

    const page = Number.isFinite(input.page)
      ? Math.max(1, Math.trunc(input.page))
      : 1;

    const size = Number.isFinite(input.size)
      ? Math.min(100, Math.max(1, Math.trunc(input.size)))
      : 20;

    return yield* repository.listStudentsPage(viewerOf(input.actor), {
      page,
      search: input.search.trim(),
      size,
    });
  }
);

export const getStudent = Effect.fn("students.getStudent")(
  function* getStudent(input: { actor: Actor; id: string }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "student",
      targetId: input.id,
      targetType: "student",
    });
    const repository = yield* StudentsRepository;

    const student = yield* repository.getStudent(
      input.id,
      viewerOf(input.actor)
    );

    if (!student) {
      return yield* studentNotFoundError("student_not_found");
    }

    yield* recordSensitiveRead({
      actor: input.actor,
      read: "student_record",
      targetId: input.id,
      targetType: "student",
    }).pipe(
      Effect.mapError((cause) =>
        studentDatabaseError("record_sensitive_read", cause)
      )
    );

    return student;
  }
);

export const listStudentOptions = Effect.fn("students.listStudentOptions")(
  function* listStudentOptions(input: { actor: Actor }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });
    const repository = yield* StudentsRepository;

    return yield* repository.listOptions;
  }
);

const sectionProblem = (
  sectionCourse: { programId: string; yearLevel: number },
  programId: string,
  yearLevel: number
) => {
  if (sectionCourse.programId !== programId) {
    return "the_section_course_must_belong_to_the_program" as const;
  }

  if (sectionCourse.yearLevel !== yearLevel) {
    return "the_section_year_must_match_the_student_year" as const;
  }

  return null;
};

export interface SaveStudentInput {
  actor: Actor;
  baseUrl?: string | undefined;
  correctionReason?: string | undefined;
  correctionSource?: string | undefined;
  email: string;
  extensionName: string;
  firstName: string;
  id?: string | null;
  middleName: string;
  programId: string;
  sectionCourseId: string;
  graduationDate?: string | undefined;
  status?: EnrollmentStatus | undefined;
  studentId: string;
  surname: string;
  yearLevel: number;
}

const identityChangesFor = (
  existing: StudentDetail,
  input: SaveStudentInput
) => {
  const inputEmail = input.email.trim().toLowerCase();

  const next = {
    email:
      inputEmail.length === 0
        ? existing.email.trim().toLowerCase()
        : inputEmail,
    extensionName: input.extensionName.trim(),
    givenName: input.firstName.trim(),
    middleName: input.middleName.trim(),
    studentId: input.studentId.trim(),
    surname: input.surname.trim(),
  };

  const previous = {
    email: existing.email.trim().toLowerCase(),
    extensionName: existing.extensionName.trim(),
    givenName: existing.firstName.trim(),
    middleName: existing.middleName.trim(),
    studentId: existing.studentId.trim(),
    surname: existing.surname.trim(),
  };

  return studentIdentityCorrectionFields.flatMap((field) =>
    previous[field] === next[field]
      ? []
      : [
          {
            field,
            from: previous[field],
            label: studentIdentityCorrectionLabels[field],
            to: next[field],
          },
        ]
  );
};

const correctionMetadataErrors = (input: SaveStudentInput) => {
  const fieldErrors: Record<string, ProfileFieldErrorReason> = {};
  const source = (input.correctionSource ?? "").trim();
  const reason = (input.correctionReason ?? "").trim();

  if (source.length === 0) {
    fieldErrors["source"] = "enter_the_source";
  } else if (source.length > 200) {
    fieldErrors["source"] = "keep_source_to_200_characters_or_fewer";
  }

  if (reason.length === 0) {
    fieldErrors["reason"] = "enter_the_reason";
  } else if (reason.length > 1000) {
    fieldErrors["reason"] = "keep_reason_to_1000_characters_or_fewer";
  }

  return fieldErrors;
};

const isCreatingStudent = (id: SaveStudentInput["id"]) =>
  id === null || id === undefined || id.length === 0;

const existingStudentFor = Effect.fn("students.existingStudentFor")(
  function* existingStudentFor(input: SaveStudentInput) {
    if (isCreatingStudent(input.id)) {
      return null;
    }

    const repository = yield* StudentsRepository;

    const existing = yield* repository.getStudent(
      input.id ?? "",
      viewerOf(input.actor)
    );

    if (existing === null || existing.userId === null) {
      return yield* studentNotFoundError("student_not_found");
    }

    return { student: existing, userId: existing.userId };
  }
);

const resolveStudentTargets = Effect.fn("students.resolveStudentTargets")(
  function* resolveStudentTargets(input: SaveStudentInput) {
    const repository = yield* StudentsRepository;
    const status = input.status ?? "enrolled";
    const options = yield* repository.listOptions;
    const program = options.programs.find((p) => p.id === input.programId);

    if (!program) {
      return yield* studentValidationError(
        "choose_the_program_the_student_studies"
      );
    }

    const [yearError] = validateProgramYearReasons(input.yearLevel, program);

    if (yearError !== undefined) {
      return yield* studentValidationError(yearError);
    }

    const sectionCourse = options.sectionCourses.find(
      (row) => row.id === input.sectionCourseId
    );

    if (!sectionCourse) {
      return yield* studentValidationError("choose_a_section_course");
    }

    const problem = sectionProblem(sectionCourse, program.id, input.yearLevel);

    if (problem !== null) {
      return yield* studentValidationError(problem);
    }

    const duplicate = yield* repository.findActiveStudent(input.studentId);

    if (duplicate && duplicate.id !== input.id) {
      return yield* studentConflictError("this_student_id_already_exists");
    }

    const email = input.email.trim().toLowerCase();

    if (email.length > 0) {
      const owner = yield* repository.findStudentByEmail(email);

      if (owner && owner.id !== input.id) {
        return yield* studentConflictError("this_email_is_already_in_use");
      }
    }

    return { email, program, sectionCourse, status };
  }
);

const prepareStudentCorrection = Effect.fn("students.prepareStudentCorrection")(
  function* prepareStudentCorrection(input: {
    email: string;
    existingUserId: string | null;
    identityChanges: readonly StudentIdentityChange[];
    reason: string;
    source: string;
  }) {
    if (input.identityChanges.length === 0) {
      return { correction: undefined, issued: null };
    }

    const emailChanged = input.identityChanges.some(
      (change) => change.field === "email"
    );

    const now = yield* DateTime.nowAsDate;

    const issued =
      emailChanged && input.existingUserId !== null
        ? createCorrectionEmailVerification({
            email: input.email,
            now,
            requestId: studentEmailChangeVerificationValue({
              email: input.email,
              userId: input.existingUserId,
            }),
          })
        : null;

    return {
      correction: {
        changes: input.identityChanges,
        emailVerification: issued?.record,
        reason: input.reason,
        source: input.source,
      },
      issued,
    };
  }
);

const queueStudentCorrectionNotice = (input: {
  correction: { reason: string; source: string };
  email: string;
  existingEmail: string;
  existingId: string;
  identityChanges: readonly StudentIdentityChange[];
  userId: string;
}) =>
  queueStudentNotice({
    recipient: {
      email: input.email.length > 0 ? input.email : input.existingEmail,
      userId: input.userId,
    },
    relatedId: input.existingId,
    relatedType: "user",
    template: studentNoticeTemplates.schoolRecordCorrection,
    variables: {
      fields: input.identityChanges.map((change) => change.label).join(", "),
      reason: input.correction.reason,
      source: input.correction.source,
    },
  }).pipe(
    Effect.mapError((cause) =>
      studentDatabaseError("could_not_save_the_student", cause)
    )
  );

const queueStudentEmailVerification = (input: {
  baseUrl: string | undefined;
  email: string;
  token: string;
  userId: string;
}) => {
  const origin = (input.baseUrl ?? "").trim().replace(/\/+$/u, "");
  const link = `${origin}/verify-email?token=${encodeURIComponent(input.token)}`;

  return queueTransactionalEmail({
    subject: "Verify your new email address",
    subjectType: "authentication",
    text: [
      "The school corrected your Catalyst account email address.",
      `Open this link to prove you own ${input.email}:`,
      link,
      "This link opens once and expires after 24 hours.",
    ].join("\n\n"),
    to: input.email,
    userId: input.userId,
  }).pipe(
    Effect.mapError((cause) =>
      studentDatabaseError("could_not_save_the_student", cause)
    )
  );
};

export const saveStudent = Effect.fn("students.saveStudent")(
  function* saveStudent(input: SaveStudentInput) {
    const creating = isCreatingStudent(input.id);

    yield* authorizeStudent({
      action: creating ? "create" : "update",
      actor: input.actor,
      resource: "student",
      targetId: input.id ?? null,
      targetType: "student",
    });

    const [firstError] = validateStudentFieldReasons(input);

    if (firstError !== undefined) {
      return yield* studentValidationError(firstError);
    }

    const existingState = yield* existingStudentFor(input);
    const existingStudent = existingState?.student ?? null;
    const existingUserId = existingState?.userId ?? null;

    const identityChanges =
      existingStudent === null
        ? []
        : identityChangesFor(existingStudent, input);

    if (identityChanges.length > 0) {
      const correctionErrors = correctionMetadataErrors(input);

      if (Object.keys(correctionErrors).length > 0) {
        return yield* new ProfileValidationError({
          fieldErrors: correctionErrors,
          transient: false,
        });
      }
    }

    const targets = yield* resolveStudentTargets(input);
    const repository = yield* StudentsRepository;

    return yield* inStudentTransaction(
      "could_not_save_the_student",
      Effect.gen(function* saveStudentTransaction() {
        if (targets.status === "graduated") {
          const graduation = yield* graduationProblem({
            profileId: input.id ?? null,
            programId: targets.program.id,
            termId: targets.sectionCourse.termId,
            date: input.graduationDate ?? "",
          });

          if (graduation !== null) {
            return yield* studentEnrollmentRuleError(graduation);
          }
        }

        const prepared = yield* prepareStudentCorrection({
          email: targets.email,
          existingUserId,
          identityChanges,
          reason: (input.correctionReason ?? "").trim(),
          source: (input.correctionSource ?? "").trim(),
        });

        const outcome = yield* repository.saveStudent({
          graduationDate: input.graduationDate,
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          email: targets.email,
          extensionName: input.extensionName,
          firstName: input.firstName,
          id: input.id ?? null,
          identityCorrection: prepared.correction,
          middleName: input.middleName,
          programId: targets.program.id,
          sectionCourseId: targets.sectionCourse.id,
          status: targets.status,
          studentId: input.studentId.trim(),
          surname: input.surname,
          termId: targets.sectionCourse.termId,
          yearLevel: input.yearLevel,
        });

        yield* recordStudentAudits(
          outcome.auditEvents,
          "could_not_save_the_student"
        );

        if (
          prepared.correction !== undefined &&
          existingStudent !== null &&
          existingUserId !== null
        ) {
          yield* queueStudentCorrectionNotice({
            correction: prepared.correction,
            email: targets.email,
            existingEmail: existingStudent.email,
            existingId: existingStudent.id,
            identityChanges,
            userId: existingUserId,
          });
        }

        if (prepared.issued !== null && existingUserId !== null) {
          yield* queueStudentEmailVerification({
            baseUrl: input.baseUrl,
            email: targets.email,
            token: prepared.issued.verification.token,
            userId: existingUserId,
          });
        }

        return { id: outcome.id };
      })
    );
  }
);
