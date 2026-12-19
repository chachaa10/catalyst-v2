import { randomUUID } from "node:crypto";

import type { Actor } from "@catalyst-v2/core/identity";
import {
	authorizePrivateUpload,
	checkUpload,
	detectFileType,
	recordCheckedUpload,
} from "@catalyst-v2/core/documents";
import type { AppError } from "@catalyst-v2/core/shared/errors";
import {
	databaseError,
	validationError,
} from "@catalyst-v2/core/shared/errors";
import { Effect, Result } from "effect";

import { getStorage } from "@/lib/neon.server";

export interface RequirementUploadInput {
	actor: Actor;
	allowedMimeTypes: readonly string[];
	bytes: Uint8Array;
	fileName: string;
	mimeType: string;
	placementSlug: string;
	sizeBytes: number;
	uploadError: string;
}

const newFileKey = () => {
	const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");

	return `files/${prefix}/${randomUUID()}`;
};

const deleteStoredObject = (storageKey: string) =>
	Effect.tryPromise({
		catch: () => databaseError("Could not remove the uploaded file."),
		try: async () => await getStorage().delete(storageKey),
	}).pipe(Effect.ignore);

export const removeRequirementStoredObject = (storageKey: string) =>
	deleteStoredObject(storageKey);

export const storeRequirementUpload = Effect.fn(
	"web.storeRequirementUpload"
)(function* storeRequirementUpload(input: RequirementUploadInput) {
	const declaredType = input.mimeType.toLowerCase();
	const allowed = input.allowedMimeTypes.map((mime) => mime.toLowerCase());

	if (!allowed.includes(declaredType)) {
		return yield* validationError(input.uploadError) satisfies AppError;
	}

	const [problem] = checkUpload({
		declaredType,
		sizeBytes: input.sizeBytes,
		type: "other",
	}).problems;

	if (problem !== undefined && problem !== "") {
		return yield* validationError(problem) satisfies AppError;
	}

	if (
		detectFileType(input.bytes) !== declaredType ||
		input.bytes.byteLength !== input.sizeBytes
	) {
		return yield* validationError(
			"The file bytes do not match the declared type or size."
		) satisfies AppError;
	}

	const owner = {
		actor: input.actor,
		ownerId: input.placementSlug,
		ownerType: "placement",
		type: "other" as const,
	};
	const ownerId = yield* authorizePrivateUpload(owner);
	const storageKey = newFileKey();

	yield* Effect.tryPromise({
		catch: () => databaseError("Could not store the uploaded file."),
		try: async () =>
			await getStorage().upload(storageKey, input.bytes, {
				contentType: declaredType,
			}),
	});

	const recordResult = yield* recordCheckedUpload({
		actor: input.actor,
		bytes: input.bytes,
		declaredType,
		fileName: input.fileName,
		ownerId,
		ownerType: "placement",
		sizeBytes: input.sizeBytes,
		storageKey,
		type: "other",
	}).pipe(Effect.result);

	if (Result.isFailure(recordResult)) {
		yield* deleteStoredObject(storageKey);

		return yield* Effect.fail(recordResult.failure);
	}

	return { documentId: recordResult.success.id, storageKey };
});
