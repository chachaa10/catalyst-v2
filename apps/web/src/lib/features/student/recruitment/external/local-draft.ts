import { settle } from "#lib/settle.ts";

import type { LocalDraft } from "./types.ts";

const STORAGE_PREFIX = "catalyst:student-external-draft:v2:";

const storageKey = (ownerKey: string) => `${STORAGE_PREFIX}${ownerKey}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const stringField = (value: unknown, fallback = "") =>
	typeof value === "string" ? value : fallback;

const optionalCompany = (value: unknown): LocalDraft["selectedCompany"] => {
	if (!isRecord(value)) {
		return null;
	}

	const companyId = stringField(value.companyId);
	const registeredName = stringField(value.registeredName);

	if (companyId.length === 0 || registeredName.length === 0) {
		return null;
	}

	return {
		address: stringField(value.address),
		companyId,
		description:
			typeof value.description === "string" ? value.description : null,
		industry: stringField(value.industry),
		registeredName,
		website: typeof value.website === "string" ? value.website : null,
	};
};

const evidenceValue = (value: unknown): LocalDraft["evidenceType"] =>
	value === "job_offer" ||
	value === "moa" ||
	value === "other" ||
	value === "acceptance_letter"
		? value
		: "acceptance_letter";

const parseDraft = (value: unknown): LocalDraft | null => {
	if (!isRecord(value)) {
		return null;
	}

	return {
		allowance: stringField(value.allowance),
		companyAddressLine: stringField(value.companyAddressLine),
		companyCity: stringField(value.companyCity),
		companyDescription: stringField(value.companyDescription),
		companyEmail: stringField(value.companyEmail),
		companyIndustry: stringField(value.companyIndustry),
		companyMode: value.companyMode === "verified" ? "verified" : "new",
		companyPhone: stringField(value.companyPhone),
		companyRegisteredName: stringField(value.companyRegisteredName),
		companyWebsite: stringField(value.companyWebsite),
		confirmNewCompany: value.confirmNewCompany === true,
		evidenceType: evidenceValue(value.evidenceType),
		evidenceVersion: stringField(value.evidenceVersion),
		expectedEndDate: stringField(value.expectedEndDate),
		expectedStartDate: stringField(value.expectedStartDate),
		notes: stringField(value.notes),
		positionTitle: stringField(value.positionTitle),
		representativeEmail: stringField(value.representativeEmail),
		representativeFullName: stringField(value.representativeFullName),
		representativePhone: stringField(value.representativePhone),
		representativePosition: stringField(value.representativePosition),
		requestSlug:
			typeof value.requestSlug === "string" && value.requestSlug.length > 0
				? value.requestSlug
				: null,
		responsibilities: stringField(value.responsibilities),
		savedAt: typeof value.savedAt === "number" ? value.savedAt : 0,
		schedule: stringField(value.schedule),
		selectedCompany: optionalCompany(value.selectedCompany),
		step: typeof value.step === "number" ? value.step : 1,
		supervisorAdditionalContact: stringField(
			value.supervisorAdditionalContact
		),
		supervisorDepartment: stringField(value.supervisorDepartment),
		supervisorEmail: stringField(value.supervisorEmail),
		supervisorName: stringField(value.supervisorName),
		supervisorPhone: stringField(value.supervisorPhone),
		supervisorPosition: stringField(value.supervisorPosition),
		workLocation: stringField(value.workLocation),
	};
};

export const loadLocalDraft = async (
	ownerKey: string
): Promise<LocalDraft | null> => {
	if (typeof window === "undefined" || ownerKey.length === 0) {
		return null;
	}

	const stored = await settle(async () =>
		window.localStorage.getItem(storageKey(ownerKey))
	);

	if (!stored.ok || stored.value === null) {
		return null;
	}

	const parsed = await settle(async () => JSON.parse(stored.value) as unknown);

	return parsed.ok ? parseDraft(parsed.value) : null;
};

export const saveLocalDraft = (ownerKey: string, draft: LocalDraft) => {
	if (typeof window === "undefined" || ownerKey.length === 0) {
		return;
	}

	window.localStorage.setItem(storageKey(ownerKey), JSON.stringify(draft));
};

export const clearLocalDraft = (ownerKey: string) => {
	if (typeof window === "undefined" || ownerKey.length === 0) {
		return;
	}

	window.localStorage.removeItem(storageKey(ownerKey));
};
