import { Effect, Option } from "effect";

export type ApplyDraftStep = 1 | 2 | 3;

export interface ApplyDraft {
	companyName: string;
	coverNote: string;
	endorsementDocumentId: string | null;
	postingSlug: string;
	resumeDocumentId: string | null;
	role: string;
	step: ApplyDraftStep;
	updatedAt: string;
}

const storagePrefix = (ownerKey: string) => `catalyst:apply-draft:${ownerKey}:`;
const draftKey = (ownerKey: string, postingSlug: string) =>
	`${storagePrefix(ownerKey)}${postingSlug}`;

const isStep = (value: unknown): value is ApplyDraftStep =>
	value === 1 || value === 2 || value === 3;

const parseJson = (raw: string) =>
	Option.getOrNull(
		Effect.runSync(
			Effect.option(
				Effect.try({
					catch: () => null,
					try: (): unknown => JSON.parse(raw)
				})
			)
		)
	);

const parseDraft = (raw: string): ApplyDraft | null => {
	const parsed = parseJson(raw);

	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
		return null;
	}

	const record = parsed as Record<string, unknown>;

	if (
		typeof record.postingSlug !== "string" ||
		typeof record.companyName !== "string" ||
		typeof record.role !== "string" ||
		typeof record.coverNote !== "string" ||
		typeof record.updatedAt !== "string" ||
		!isStep(record.step)
	) {
		return null;
	}

	const documentId = (value: unknown) =>
		typeof value === "string" && value.length > 0 ? value : null;

	return {
		companyName: record.companyName,
		coverNote: record.coverNote,
		endorsementDocumentId: documentId(record.endorsementDocumentId),
		postingSlug: record.postingSlug,
		resumeDocumentId: documentId(record.resumeDocumentId),
		role: record.role,
		step: record.step,
		updatedAt: record.updatedAt
	};
};

export const readApplyDraft = (
	ownerKey: string,
	postingSlug: string
): ApplyDraft | null => {
	if (typeof localStorage === "undefined") {
		return null;
	}

	const raw = localStorage.getItem(draftKey(ownerKey, postingSlug));

	if (raw === null) {
		return null;
	}

	const draft = parseDraft(raw);

	return draft !== null && draft.postingSlug === postingSlug ? draft : null;
};

export const writeApplyDraft = (ownerKey: string, draft: ApplyDraft) => {
	if (typeof localStorage === "undefined") {
		return;
	}

	localStorage.setItem(draftKey(ownerKey, draft.postingSlug), JSON.stringify(draft));
};

export const clearApplyDraft = (ownerKey: string, postingSlug: string) => {
	if (typeof localStorage === "undefined") {
		return;
	}

	localStorage.removeItem(draftKey(ownerKey, postingSlug));
};

export const listApplyDrafts = (ownerKey: string): ApplyDraft[] => {
	if (typeof localStorage === "undefined") {
		return [];
	}

	const prefix = storagePrefix(ownerKey);
	const drafts: ApplyDraft[] = [];

	for (let index = 0; index < localStorage.length; index += 1) {
		const key = localStorage.key(index);

		if (key === null || !key.startsWith(prefix)) {
			continue;
		}

		const raw = localStorage.getItem(key);

		if (raw === null) {
			continue;
		}

		const draft = parseDraft(raw);

		if (draft !== null) {
			drafts.push(draft);
		}
	}

	return drafts.toSorted((left, right) =>
		right.updatedAt.localeCompare(left.updatedAt)
	);
};
