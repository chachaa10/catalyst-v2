import { fileStorageError } from "@core/modules/documents/application/errors/file-storage";
import type { FileStorageContract } from "@core/modules/documents/application/ports/file-storage";
import { FileStorage } from "@core/modules/documents/application/ports/file-storage";
import {
  defaultResiliencePolicy,
  withPortResilience,
} from "@core/shared/resilience";
import type { ResiliencePolicy } from "@core/shared/resilience";
import { Context, Layer } from "effect";

const timedOut = () =>
  fileStorageError({
    reason: "storage_timeout",
    transient: true,
  });

export const resilientFileStorage = (
  base: FileStorageContract,
  policy: ResiliencePolicy = defaultResiliencePolicy
) =>
  ({
    delete: (key) =>
      withPortResilience(base.delete(key), { onTimeout: timedOut, policy }),
    downloadLink: (input) =>
      withPortResilience(base.downloadLink(input), {
        onTimeout: timedOut,
        policy,
      }),
    upload: (input) =>
      withPortResilience(base.upload(input), { onTimeout: timedOut, policy }),
  }) satisfies FileStorageContract;

export const resilientFileStorageLayer = (
  base: Layer.Layer<FileStorage>,
  policy: ResiliencePolicy = defaultResiliencePolicy
) =>
  base.pipe(
    Layer.flatMap((context) => {
      const service = Context.get(context, FileStorage);

      return Layer.succeed(
        FileStorage,
        FileStorage.of(resilientFileStorage(service, policy))
      );
    })
  );
