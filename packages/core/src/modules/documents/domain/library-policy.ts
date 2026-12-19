import type { ScanStatus } from "./file-policy";

export const libraryKinds = ["resume", "supporting"] as const;

export type LibraryKind = (typeof libraryKinds)[number];

export const libraryFileKinds = [
  "resume",
  "supporting",
  "previous_resume",
] as const;

export type LibraryFileKind = (typeof libraryFileKinds)[number];

export const libraryAcceptedResumeTypes = ["application/pdf"] as const;

export const libraryAcceptedSupportingTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export interface LibraryFileRow {
  createdAt: string;
  fileName: string;
  id: string;
  kind: LibraryFileKind;
  mimeType: string;
  scanStatus: ScanStatus;
  sizeBytes: number;
}

export interface LibraryWorkspaceData {
  currentResume: LibraryFileRow | null;
  previousResumes: LibraryFileRow[];
  supporting: LibraryFileRow[];
}

export interface LibraryWorkspaceView extends LibraryWorkspaceData {
  acceptedResumeTypes: readonly string[];
  acceptedSupportingTypes: readonly string[];
  maxResumeBytes: number;
  maxSupportingBytes: number;
}
