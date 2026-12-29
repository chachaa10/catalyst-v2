import { openPrivateFile } from "@core/modules/documents/documents.public";
import type { Actor } from "@core/shared/actor";
import { Config, Effect } from "effect";
import { zipSync } from "fflate";

import { readStudentOjtRecordDetail } from "./ojt-records";
import { ojtRecordsNotFoundError } from "./ojt-records-errors";

export const archiveLimitMb = Config.Int("NARRATIVE_ARCHIVE_MAX_MB").pipe(
  Config.withDefault(25),
  Effect.map((value) => Math.min(40, Math.max(1, value)))
);

interface Selection {
  actor: Actor;
  placementSlug: string;
}

export const listNarrativeDocuments = Effect.fn(
  "ojt-records.listNarrativeDocuments"
)(function* listNarrativeDocuments(input: Selection) {
  const record = yield* readStudentOjtRecordDetail(input);

  const initial = new Set(
    record.finalEvidence.flatMap((row) =>
      row.stage === "pre_deployment" && row.file ? [row.file.documentId] : []
    )
  );

  const weekly = new Set(
    record.weeks.map((week) => week.reportFile?.documentId)
  );

  const eligible = record.signedFiles.filter(
    (file) => weekly.has(file.documentId) || initial.has(file.documentId)
  );

  return [
    ...new Map(
      eligible.map(({ documentId, fileName, sizeBytes, title }) => [
        documentId,
        { documentId, fileName, sizeBytes, title },
      ])
    ).values(),
  ];
});

export const downloadNarrativeDocuments = Effect.fn(
  "ojt-records.downloadNarrativeDocuments"
)(function* downloadNarrativeDocuments<E>(
  input: Selection & {
    documentIds: readonly string[];
    read: (key: string, limit: number) => Effect.Effect<Uint8Array | null, E>;
  }
) {
  const limit = (yield* archiveLimitMb) * 1024 * 1024;

  if (input.documentIds.length > 100) {
    return yield* ojtRecordsNotFoundError("submission");
  }

  const candidates = yield* listNarrativeDocuments(input);
  const ids = new Set(input.documentIds);
  const selected = candidates.filter((file) => ids.has(file.documentId));

  if (
    selected.reduce((sum, file) => sum + file.sizeBytes, 0) > limit ||
    !ids.size ||
    selected.length !== ids.size
  ) {
    return yield* ojtRecordsNotFoundError("submission");
  }

  const { actor } = input;

  const authorize = Effect.fn(function* authorize(
    file: (typeof selected)[number]
  ) {
    const document = yield* openPrivateFile({
      actor,
      documentId: file.documentId,
    });

    return document;
  });

  const files = yield* Effect.forEach(selected, (file) => authorize(file), {
    concurrency: 1,
  });

  const entries: Record<string, Uint8Array> = {};
  let remaining = limit;

  for (const [index, file] of files.entries()) {
    const bytes = yield* input.read(file.storageKey, remaining);

    if (!bytes || bytes.length > remaining) {
      return yield* ojtRecordsNotFoundError("submission");
    }

    remaining -= bytes.length;
    const name = file.fileName.replaceAll(/[^a-zA-Z0-9_. -]/gu, "_");
    entries[`${index + 1}-${name}`] = bytes;
  }

  return yield* Effect.try({
    try: () => zipSync(entries, { level: 0 }),
    catch: () => ojtRecordsNotFoundError("submission"),
  });
});
