import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  AuditRow,
  CreateSectionCourseInput,
  CreateSectionInput,
  CreateTermInput,
  PermissionRow,
  SectionCourseDetail,
  SectionDetail,
  SectionRow,
  TermDetail,
  TermRow,
} from "../../domain/academics";

export interface AcademicsRepositoryShape {
  readonly listTerms: (filter: {
    search: string;
    state: string;
  }) => Effect.Effect<TermRow[], AppError>;
  readonly getTerm: (id: string) => Effect.Effect<TermDetail | null, AppError>;
  readonly findActiveTerm: () => Effect.Effect<TermDetail | null, AppError>;
  readonly createTerm: (
    input: CreateTermInput & { actorId: string }
  ) => Effect.Effect<TermDetail, AppError>;
  readonly setTermState: (input: {
    actorId: string;
    actorRole: string;
    id: string;
    note: string;
    state: string;
  }) => Effect.Effect<TermDetail, AppError>;
  readonly listSections: (filter: {
    programCode: string;
    search: string;
    termCode: string;
  }) => Effect.Effect<SectionRow[], AppError>;
  readonly getSection: (
    id: string
  ) => Effect.Effect<SectionDetail | null, AppError>;
  readonly createSection: (
    input: CreateSectionInput & { actorId: string }
  ) => Effect.Effect<SectionDetail, AppError>;
  readonly getSectionCourse: (
    id: string
  ) => Effect.Effect<SectionCourseDetail | null, AppError>;
  readonly createSectionCourse: (
    input: CreateSectionCourseInput & { actorId: string }
  ) => Effect.Effect<SectionCourseDetail, AppError>;
  readonly reassignAdviser: (input: {
    actorId: string;
    adviserId: string;
    id: string;
    reason: string;
  }) => Effect.Effect<SectionCourseDetail, AppError>;
  readonly auditFor: (
    targetType: string,
    targetId: string
  ) => Effect.Effect<AuditRow[], AppError>;
  readonly listPermissions: () => Effect.Effect<PermissionRow[], AppError>;
  readonly savePermissions: (input: {
    actorId: string;
    grants: PermissionRow[];
  }) => Effect.Effect<PermissionRow[], AppError>;
}

export class AcademicsRepository extends Context.Service<
  AcademicsRepository,
  AcademicsRepositoryShape
>()("catalyst-v2/academics/AcademicsRepository") {}
