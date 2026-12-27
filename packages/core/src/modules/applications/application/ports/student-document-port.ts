import type { StudentDocumentLibrary } from "@core/modules/applications/domain/application";
import type { Actor } from "@core/shared/actor";
import { Context } from "effect";

import type { ApplicationAuditEvent } from "./applications-ports";
import type { ApplicationsRepositoryEffect } from "./repository-effect";

export interface RecordedDocumentUpload {
  documentId: string;
  scanStatus: "pending";
  auditEvents: readonly ApplicationAuditEvent[];
}

export interface StudentDocumentPortContract {
  readonly getStudentApplicationDocument: (input: {
    actor: Actor;
    applicationId: string;
    documentId: string;
  }) => ApplicationsRepositoryEffect<{
    fileName: string;
    mimeType: string;
    storageKey: string;
  }>;
  readonly listStudentDocuments: (input: {
    actor: Actor;
  }) => ApplicationsRepositoryEffect<StudentDocumentLibrary>;
  readonly recordStudentDocumentUpload: (input: {
    actor: Actor;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
    type: "endorsement_letter" | "other" | "resume";
  }) => ApplicationsRepositoryEffect<RecordedDocumentUpload>;
}

export class StudentDocumentPort extends Context.Service<
  StudentDocumentPort,
  StudentDocumentPortContract
>()("catalyst-v2/applications/StudentDocumentPort") {}
