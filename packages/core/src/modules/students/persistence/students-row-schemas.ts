import { jsonObjectRowSchema } from "@core/shared/persistence-row";
import { Schema } from "effect";

const array = <S extends Schema.Constraint>(schema: S) =>
  Schema.mutable(Schema.Array(schema));

export const jsonObjectSchema = jsonObjectRowSchema;

const placementStatusSchema = Schema.Literals([
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
  "completed",
  "cancelled",
  "terminated",
]);

const userStatusSchema = Schema.Literals([
  "pending_activation",
  "active",
  "deactivated",
  "archived",
]);

const enrollmentStatusSchema = Schema.Literals([
  "enrolled",
  "inactive",
  "graduated",
  "withdrawn",
]);

const termStatusSchema = Schema.Literals([
  "upcoming",
  "active",
  "closed",
  "archived",
]);

const protectedChangeStatusSchema = Schema.Literals([
  "pending",
  "under_review",
  "approved",
  "rejected",
  "cancelled",
  "superseded",
]);

const scanStatusSchema = Schema.Literals(["pending", "clean", "infected"]);

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const idSlugRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
});

export const studentRecordSchema = Schema.Struct({
  email: Schema.String,
  enrollments: array(
    Schema.Struct({
      program: Schema.Struct({
        abbreviation: Schema.String,
        slug: Schema.String,
      }),
      section: Schema.NullOr(
        Schema.Struct({
          generatedName: Schema.String,
          sectionIdentifier: Schema.String,
          slug: Schema.String,
        })
      ),
      graduationDate: Schema.NullOr(Schema.Date),
      status: enrollmentStatusSchema,
      yearLevel: Schema.Finite,
    })
  ),
  extensionName: Schema.NullOr(Schema.String),
  givenName: Schema.String,
  id: Schema.BigInt,
  middleName: Schema.NullOr(Schema.String),
  placementsStudent: array(Schema.Struct({ status: placementStatusSchema })),
  slug: Schema.String,
  status: userStatusSchema,
  studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  surname: Schema.String,
});

export const programOptionRowSchema = Schema.Struct({
  abbreviation: Schema.String,
  name: Schema.String,
  ojtStartYear: Schema.Finite,
  slug: Schema.String,
});

export const sectionCourseOptionRowSchema = Schema.Struct({
  generatedName: Schema.String,
  program: Schema.Struct({ slug: Schema.String }),
  slug: Schema.String,
  term: Schema.Struct({ slug: Schema.String }),
  yearLevel: Schema.Finite,
});

export const termRefRowSchema = Schema.Struct({
  code: Schema.String,
  slug: Schema.String,
});

export const sectionForTermRowSchema = Schema.Struct({
  generatedName: Schema.String,
  program: Schema.Struct({ slug: Schema.String }),
  sectionIdentifier: Schema.String,
  slug: Schema.String,
  term: Schema.Struct({ slug: Schema.String }),
  yearLevel: Schema.Finite,
});

export const enrollmentStatusRowSchema = Schema.Struct({
  status: enrollmentStatusSchema,
});

export const programRefRowSchema = Schema.Struct({
  id: Schema.BigInt,
  institutionId: Schema.NullOr(Schema.BigInt),
});

export const programRefWithSlugRowSchema = Schema.Struct({
  id: Schema.BigInt,
  institutionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
});

export const existingStudentRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
  slug: Schema.String,
});

export const correctionRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  previousValues: Schema.NullOr(jsonObjectSchema),
  proposedChanges: jsonObjectSchema,
  reason: Schema.String,
  reviewReason: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: protectedChangeStatusSchema,
});

export const createdCorrectionRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.BigInt,
  previousValues: Schema.NullOr(jsonObjectSchema),
  proposedChanges: jsonObjectSchema,
  reason: Schema.String,
  reviewReason: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: protectedChangeStatusSchema,
});

export const resumeFileRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  originalFilename: Schema.String,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
});

export const profileSnapshotRowSchema = Schema.Struct({
  accountCorrectionRequestsTargetUser: array(correctionRowSchema),
  address: Schema.NullOr(Schema.String),
  birthday: Schema.NullOr(Schema.Date),
  email: Schema.String,
  enrollments: array(
    Schema.Struct({
      program: Schema.Struct({
        abbreviation: Schema.String,
        institution: Schema.Struct({ name: Schema.String }),
        name: Schema.String,
        requiredHoursDefault: Schema.Finite,
      }),
      section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
      status: enrollmentStatusSchema,
      term: Schema.Struct({
        name: Schema.String,
        status: termStatusSchema,
      }),
      yearLevel: Schema.Finite,
    })
  ),
  extensionName: Schema.NullOr(Schema.String),
  sex: Schema.NullOr(Schema.String),
  givenName: Schema.String,
  image: Schema.NullOr(Schema.String),
  middleName: Schema.NullOr(Schema.String),
  phoneNumber: Schema.NullOr(Schema.String),
  placementsStudent: array(
    Schema.Struct({
      adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
      company: Schema.Struct({ registeredName: Schema.String }),
      requiredHoursSnapshot: Schema.Finite,
      status: placementStatusSchema,
    })
  ),
  postalCode: Schema.NullOr(Schema.String),
  slug: Schema.String,
  studentProfile: Schema.NullOr(
    Schema.Struct({
      bio: Schema.NullOr(Schema.String),
      preferredLocations: Schema.NullOr(Schema.String),
      resumeFile: Schema.NullOr(resumeFileRowSchema),
      studentId: Schema.String,
    })
  ),
  studentSkills: array(
    Schema.Struct({
      skill: Schema.Struct({
        archivedAt: Schema.NullOr(Schema.Date),
        name: Schema.String,
        slug: Schema.String,
      }),
    })
  ),
  surname: Schema.String,
});

export const institutionSlugRowSchema = Schema.Struct({
  slug: Schema.String,
});

export const activeStudentRowSchema = Schema.Struct({
  user: Schema.Struct({
    email: Schema.String,
    givenName: Schema.String,
    id: Schema.BigInt,
    slug: Schema.String,
    surname: Schema.String,
  }),
});

export const activeStudentWithIdRowSchema = Schema.Struct({
  studentId: Schema.String,
  user: Schema.Struct({
    email: Schema.String,
    givenName: Schema.String,
    id: Schema.BigInt,
    slug: Schema.String,
    surname: Schema.String,
  }),
});

export const studentEmailRowSchema = Schema.Struct({
  email: Schema.String,
  slug: Schema.String,
});

export const enrollmentStatusWithStudentRowSchema = Schema.Struct({
  status: enrollmentStatusSchema,
  studentId: Schema.BigInt,
});

export const accountCandidateRowSchema = Schema.Struct({
  accounts: array(Schema.Struct({ id: Schema.BigInt })),
  email: Schema.String,
  enrollments: array(
    Schema.Struct({ program: Schema.Struct({ slug: Schema.String }) })
  ),
  extensionName: Schema.NullOr(Schema.String),
  givenName: Schema.String,
  middleName: Schema.NullOr(Schema.String),
  slug: Schema.String,
  studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  surname: Schema.String,
});

export const skillOptionRowSchema = Schema.Struct({
  name: Schema.String,
  slug: Schema.String,
});

export const skillRowSchema = Schema.Struct({
  id: Schema.BigInt,
  name: Schema.String,
  slug: Schema.String,
});

export const settingValueRowSchema = Schema.Struct({
  settingValue: Schema.Union([Schema.String, Schema.Finite]),
});

export const personalUserRowSchema = Schema.Struct({
  address: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  phoneNumber: Schema.NullOr(Schema.String),
  postalCode: Schema.NullOr(Schema.String),
  slug: Schema.String,
  studentProfile: Schema.NullOr(
    Schema.Struct({
      bio: Schema.NullOr(Schema.String),
      id: Schema.BigInt,
    })
  ),
});

export const skillsUserRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  studentProfile: Schema.NullOr(
    Schema.Struct({
      id: Schema.BigInt,
      preferredLocations: Schema.NullOr(Schema.String),
    })
  ),
  studentSkills: array(
    Schema.Struct({
      id: Schema.BigInt,
      skill: Schema.Struct({
        name: Schema.String,
        slug: Schema.String,
      }),
      skillId: Schema.BigInt,
    })
  ),
});

export const originalFilenameRowSchema = Schema.Struct({
  originalFilename: Schema.String,
});

export const userImageRowSchema = Schema.Struct({
  id: Schema.BigInt,
  image: Schema.NullOr(Schema.String),
});

export const userImageSlugRowSchema = Schema.Struct({
  id: Schema.BigInt,
  image: Schema.NullOr(Schema.String),
  slug: Schema.String,
});

export const profilePhotoFileRowSchema = Schema.Struct({
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  storageKey: Schema.String,
});
