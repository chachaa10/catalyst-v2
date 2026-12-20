import type { FileStorageError } from "@core/modules/documents/application/errors/file-storage";
import { Context } from "effect";
import type { Effect } from "effect";

export interface FileUploadInput {
  readonly bytes: Uint8Array;
  readonly contentType: string;
  readonly key: string;
}

export interface FileDownloadLinkInput {
  readonly contentType: string;
  readonly expiresInSeconds: number;
  readonly fileName: string;
  readonly inline: boolean;
  readonly key: string;
}

export interface FileStorageContract {
  readonly delete: (key: string) => Effect.Effect<void, FileStorageError>;
  readonly downloadLink: (
    input: FileDownloadLinkInput
  ) => Effect.Effect<string, FileStorageError>;
  readonly upload: (
    input: FileUploadInput
  ) => Effect.Effect<void, FileStorageError>;
}

export class FileStorage extends Context.Service<
  FileStorage,
  FileStorageContract
>()("catalyst-v2/documents/FileStorage") {}
