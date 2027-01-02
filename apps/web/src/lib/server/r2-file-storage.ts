import type {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { FileStorage, fileStorageError } from "@catalyst-v2/core/documents";
import type {
  FileDownloadLinkInput,
  FileStorageContract,
} from "@catalyst-v2/core/documents";
import { Effect, Layer, Option, Schema } from "effect";

export interface StoredFileObject {
  readonly body: ReadableStream<Uint8Array> | string | null;
  readonly httpEtag: string;
  readonly size: number;
}

export interface PutObjectInput {
  readonly bytes: Uint8Array;
  readonly contentType: string;
  readonly key: string;
}

export interface ObjectStore {
  readonly deleteObject: (
    key: string
  ) => Effect.Effect<void, ReturnType<typeof fileStorageError>>;
  readonly getObject: (
    key: string
  ) => Effect.Effect<
    StoredFileObject | null,
    ReturnType<typeof fileStorageError>
  >;
  readonly putObject: (
    input: PutObjectInput
  ) => Effect.Effect<void, ReturnType<typeof fileStorageError>>;
}

export interface S3Response {
  readonly Body?: {
    readonly transformToWebStream: () => ReadableStream<Uint8Array>;
  };
  readonly ContentLength?: number;
  readonly ETag?: string;
}

export type S3Command =
  | DeleteObjectCommand
  | GetObjectCommand
  | PutObjectCommand;

export interface S3SendClient {
  readonly send: (command: S3Command) => Promise<S3Response>;
}

const loadS3 = () => import("@aws-sdk/client-s3");

const failureOf = (cause: unknown) =>
  fileStorageError({
    cause,
    detail:
      cause instanceof Error && cause.message.length > 0
        ? cause.message
        : undefined,
    reason: "storage_failed",
    transient: true,
  });

const missingObjectSchema = Schema.Struct({
  $metadata: Schema.optional(
    Schema.Struct({
      httpStatusCode: Schema.optional(Schema.Finite),
    })
  ),
  code: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
});

const isMissingObject = (cause: unknown) => {
  const decoded = Schema.decodeUnknownOption(missingObjectSchema)(cause);

  if (Option.isNone(decoded)) {
    return false;
  }

  const { $metadata, code, name } = decoded.value;

  return (
    $metadata?.httpStatusCode === 404 ||
    code === "ENOENT" ||
    name === "NoSuchKey" ||
    name === "NotFound"
  );
};

const runS3 = <A>(use: () => Promise<A>) =>
  Effect.tryPromise({
    catch: failureOf,
    try: use,
  });

export const createR2ObjectStore = (client: S3SendClient, bucket: string) => {
  const store = {
    deleteObject: (key: string) =>
      runS3(async () => {
        const { DeleteObjectCommand } = await loadS3();

        await client.send(
          new DeleteObjectCommand({ Bucket: bucket, Key: key })
        );
      }),
    getObject: (key: string) =>
      runS3(async () => {
        const { GetObjectCommand } = await loadS3();

        return await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: key })
        );
      }).pipe(
        Effect.map((response) => {
          const body = response.Body?.transformToWebStream() ?? null;

          return {
            body,
            httpEtag: response.ETag ?? "",
            size: response.ContentLength ?? 0,
          };
        })
      ),
    putObject: (input: PutObjectInput) =>
      runS3(async () => {
        const { PutObjectCommand } = await loadS3();

        await client.send(
          new PutObjectCommand({
            Body: input.bytes,
            Bucket: bucket,
            CacheControl: "private, no-store",
            ContentType: input.contentType,
            Key: input.key,
          })
        );
      }),
  } satisfies ObjectStore;

  return store;
};

export interface R2FileStorageOptions {
  readonly downloadLink: (
    input: FileDownloadLinkInput
  ) => Effect.Effect<string, ReturnType<typeof fileStorageError>>;
  readonly store: ObjectStore;
}

export const createR2FileStorage = ({
  downloadLink,
  store,
}: R2FileStorageOptions) => {
  const storage: FileStorageContract = {
    delete: (key) => store.deleteObject(key),
    downloadLink,
    upload: (input) => store.putObject(input),
  };

  const readStoredFile = (key: string) =>
    store.getObject(key).pipe(
      Effect.catchIf(
        (error) => isMissingObject(error.cause),
        () => Effect.succeed(null)
      )
    );

  return {
    layer: Layer.succeed(FileStorage, FileStorage.of(storage)),
    readStoredFile,
    storage,
  };
};

export const createR2Client = async (config: {
  readonly accessKeyId: string;
  readonly accountId: string;
  readonly secretAccessKey: string;
}) => {
  const { S3Client } = await loadS3();

  return new S3Client({
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    region: "auto",
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
};
