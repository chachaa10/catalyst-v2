import type {
  StudentApplicationDetail,
  StudentApplicationListItem,
} from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface StudentApplicationPortContract {
  readonly confirmInterview: (input: {
    actor: Actor;
    applicationId: string;
  }) => ApplicationsRepositoryEffect<StudentApplicationDetail>;
  readonly getStudentApplicationDetail: (input: {
    actor: Actor;
    applicationId: string;
  }) => ApplicationsRepositoryEffect<StudentApplicationDetail>;
  readonly getStudentPublicKey: (input: {
    actor: Actor;
  }) => ApplicationsRepositoryEffect<string>;
  readonly listStudentApplications: (input: {
    actor: Actor;
  }) => ApplicationsRepositoryEffect<StudentApplicationListItem[]>;
  readonly requestInterviewReschedule: (input: {
    actor: Actor;
    applicationId: string;
    reason: string;
  }) => ApplicationsRepositoryEffect<StudentApplicationDetail>;
}

export class StudentApplicationPort extends Context.Service<
  StudentApplicationPort,
  StudentApplicationPortContract
>()("catalyst-v2/applications/StudentApplicationPort") {}
