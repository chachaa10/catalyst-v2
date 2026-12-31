import { jsonObjectRowSchema } from "@core/shared/persistence-row";
import { Schema } from "effect";

export const jsonObjectSchema = jsonObjectRowSchema;

const semesterSchema = Schema.Literals(["first", "second", "summer"]);

const termStatusSchema = Schema.Literals([
  "upcoming",
  "active",
  "closed",
  "archived",
]);

const programStatusSchema = Schema.Literals(["active", "inactive", "archived"]);

const sectionStatusSchema = Schema.Literals(["active", "archived"]);

const assignmentStatusSchema = Schema.Literals([
  "active",
  "revoked",
  "superseded",
]);

const enrollmentStatusSchema = Schema.Literals([
  "enrolled",
  "inactive",
  "graduated",
  "withdrawn",
]);

const userRoleSchema = Schema.Literals([
  "admin",
  "auditor",
  "company_representative",
  "student",
  "adviser",
]);

const userStatusSchema = Schema.Literals([
  "pending_activation",
  "active",
  "deactivated",
  "archived",
]);

const institutionSchema = Schema.Struct({
  id: Schema.BigInt,
  name: Schema.String,
  slug: Schema.String,
});

export const termRecordSchema = Schema.Struct({
  _count: Schema.Struct({
    courses: Schema.Finite,
    enrollments: Schema.Finite,
    sections: Schema.Finite,
  }),
  academicYear: Schema.String,
  archivedAt: Schema.NullOr(Schema.Date),
  code: Schema.String,
  createdAt: Schema.Date,
  endDate: Schema.Date,
  id: Schema.BigInt,
  institutionId: Schema.BigInt,
  name: Schema.String,
  semester: semesterSchema,
  slug: Schema.String,
  startDate: Schema.Date,
  status: termStatusSchema,
  updatedAt: Schema.Date,
});

export const programRecordSchema = Schema.Struct({
  _count: Schema.Struct({
    enrollments: Schema.Finite,
    sections: Schema.Finite,
  }),
  abbreviation: Schema.String,
  archivedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  name: Schema.String,
  ojtStartYear: Schema.Finite,
  requiredHoursDefault: Schema.Finite,
  slug: Schema.String,
  status: programStatusSchema,
});

export const sectionRecordSchema = Schema.Struct({
  _count: Schema.Struct({
    adviserAssignments: Schema.Finite,
    enrollments: Schema.Finite,
  }),
  archivedAt: Schema.NullOr(Schema.Date),
  generatedName: Schema.String,
  id: Schema.BigInt,
  program: Schema.Struct({
    abbreviation: Schema.String,
    id: Schema.BigInt,
    name: Schema.String,
    ojtStartYear: Schema.Finite,
    slug: Schema.String,
  }),
  sectionIdentifier: Schema.String,
  slug: Schema.String,
  term: Schema.Struct({
    academicYear: Schema.String,
    archivedAt: Schema.NullOr(Schema.Date),
    id: Schema.BigInt,
    semester: semesterSchema,
    slug: Schema.String,
    status: termStatusSchema,
  }),
  yearLevel: Schema.Finite,
});

const assignmentSectionSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  generatedName: Schema.String,
  id: Schema.BigInt,
  program: Schema.Struct({ slug: Schema.String }),
  slug: Schema.String,
  term: Schema.Struct({ slug: Schema.String }),
});

export const assignmentRecordSchema = Schema.Struct({
  adviser: Schema.Struct({ id: Schema.BigInt, name: Schema.String }),
  adviserId: Schema.BigInt,
  programId: Schema.NullOr(Schema.BigInt),
  revokedAt: Schema.NullOr(Schema.Date),
  section: Schema.NullOr(assignmentSectionSchema),
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: assignmentStatusSchema,
  term: Schema.Struct({ slug: Schema.String }),
  termId: Schema.BigInt,
  yearLevel: Schema.NullOr(Schema.Finite),
});

export const rosterRowSchema = Schema.Struct({
  student: Schema.Struct({
    name: Schema.String,
    studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  }),
});

export const termRangeRowSchema = Schema.Struct({
  endDate: Schema.Date,
  id: Schema.BigInt,
  slug: Schema.String,
  startDate: Schema.Date,
});

export const calendarTermRowSchema = Schema.Struct({
  endDate: Schema.Date,
  startDate: Schema.Date,
});

export const adviserOptionRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
  name: Schema.String,
});

export const enrollmentCountRowSchema = Schema.Struct({
  _count: Schema.Struct({ _all: Schema.Finite }),
  sectionId: Schema.NullOr(Schema.BigInt),
});

export const institutionRowSchema = institutionSchema;

export const userLookupSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  role: userRoleSchema,
  slug: Schema.String,
  status: userStatusSchema,
});

export const programLookupSchema = Schema.Struct({
  abbreviation: Schema.String,
  id: Schema.BigInt,
  ojtStartYear: Schema.Finite,
  slug: Schema.String,
});

export const termLookupSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  slug: Schema.String,
  status: termStatusSchema,
});

export const termStateSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  code: Schema.String,
  id: Schema.BigInt,
  institutionId: Schema.BigInt,
  slug: Schema.String,
  status: termStatusSchema,
});

export const sectionTxSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  generatedName: Schema.String,
  id: Schema.BigInt,
  program: Schema.Struct({ ojtStartYear: Schema.Finite }),
  programId: Schema.BigInt,
  sectionIdentifier: Schema.String,
  slug: Schema.String,
  status: sectionStatusSchema,
  term: Schema.Struct({ archivedAt: Schema.NullOr(Schema.Date) }),
  termId: Schema.BigInt,
  yearLevel: Schema.Finite,
});

export const txAssignmentSchema = Schema.Struct({
  adviser: Schema.Struct({ name: Schema.String }),
  adviserId: Schema.BigInt,
  id: Schema.BigInt,
  programId: Schema.NullOr(Schema.BigInt),
  revokedAt: Schema.NullOr(Schema.Date),
  section: Schema.NullOr(
    Schema.Struct({
      archivedAt: Schema.NullOr(Schema.Date),
      generatedName: Schema.String,
      id: Schema.BigInt,
      program: Schema.Struct({ id: Schema.BigInt, slug: Schema.String }),
      programId: Schema.BigInt,
      sectionIdentifier: Schema.String,
      slug: Schema.String,
      term: Schema.Struct({
        archivedAt: Schema.NullOr(Schema.Date),
        slug: Schema.String,
        status: termStatusSchema,
      }),
      termId: Schema.BigInt,
      yearLevel: Schema.Finite,
    })
  ),
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: assignmentStatusSchema,
  termId: Schema.BigInt,
  yearLevel: Schema.NullOr(Schema.Finite),
});

export const enrollmentLookupSchema = Schema.Struct({
  programId: Schema.BigInt,
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: enrollmentStatusSchema,
  yearLevel: Schema.Finite,
});

export const enrollmentSavedSchema = Schema.Struct({
  slug: Schema.String,
  status: enrollmentStatusSchema,
});

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const auditRowSchema = Schema.Struct({
  action: Schema.String,
  actorId: Schema.NullOr(Schema.BigInt),
  actorRole: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  entityId: Schema.NullOr(Schema.BigInt),
  entitySlug: Schema.NullOr(Schema.String),
  entityType: Schema.String,
  id: Schema.BigInt,
  newValues: Schema.NullOr(jsonObjectSchema),
  reason: Schema.NullOr(Schema.String),
  requestId: Schema.NullOr(Schema.String),
});

export const termOverlapSchema = Schema.Struct({
  endDate: Schema.Date,
  startDate: Schema.Date,
});

export const programCourseSchema = Schema.Struct({
  name: Schema.String,
  requiredHoursDefault: Schema.Finite,
  slug: Schema.String,
});

export const sectionLookupSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  programId: Schema.BigInt,
  slug: Schema.String,
  termId: Schema.BigInt,
  yearLevel: Schema.Finite,
});
