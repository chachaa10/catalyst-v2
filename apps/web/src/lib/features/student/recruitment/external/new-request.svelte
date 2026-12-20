<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import { enhance } from "$app/forms";
	import type { ActionResult, SubmitFunction } from "$app/forms";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { Option, Schema } from "effect";
	import { onMount, untrack } from "svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Checkbox from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Progress } from "#lib/components/ui/progress/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import * as ToggleGroup from "#lib/components/ui/toggle-group/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import {
		formatStudentDate,
		studentStatusLabel,
	} from "#lib/features/student/format.ts";
	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";
	import { cn } from "#lib/utils.js";

	import {
		clearLocalDraft,
		loadLocalDraft,
		saveLocalDraft,
	} from "./local-draft.ts";
	import type {
		CompanyMode,
		DuplicateMatch,
		EvidenceType,
		ExternalNewPageData,
		ExternalNewReadyData,
		ExternalRequestDetailView,
		LocalDraft,
		VerifiedCompanyOption,
	} from "./types.ts";
	import {
		companyModeLabel,
		companyReviewMeta,
		companySourceLabel,
		companyStatusLabel,
		evidenceTypeOptions,
		externalStatusMeta,
		feedbackSectionLabels,
		searchUrl,
		stepUrl,
		steps,
	} from "./view.ts";

	interface Props {
		data: ExternalNewPageData;
	}

	const duplicateMatchSchema = Schema.Struct({
		address: Schema.String,
		companyId: Schema.String,
		industry: Schema.String,
		reasons: Schema.Array(
			Schema.Literals([
				"address",
				"contact_email",
				"contact_phone",
				"email_domain",
				"name",
			])
		),
		registeredName: Schema.String,
	});

	const stepFailureSchema = Schema.Struct({
		duplicateMatches: Schema.optional(Schema.Array(duplicateMatchSchema)),
		error: Schema.optional(Schema.String),
		fieldErrors: Schema.optional(Schema.Record(Schema.String, Schema.String)),
	});

	let { data }: Props = $props();

	const initial = untrack(() => {
		const ready = data.kind === "ready" ? data : null;
		const request = ready?.request ?? null;
		const verified = ready?.verifiedCompany ?? request?.verifiedCompany ?? null;

		const companyMode: CompanyMode =
			ready?.verifiedCompany !== null && ready?.verifiedCompany !== undefined
				? "verified"
				: (request?.companyMode ?? "new");

		return {
			companyMode,
			newInitial: request?.companyMode === "new" ? request : null,
			ready,
			request,
			verified,
		};
	});

	const initialRequest = initial.request;
	const initialVerified = initial.verified;
	const initialCompanyMode = initial.companyMode;
	const {newInitial} = initial;

	let step = $derived(data.step);

	const requestSlug = $derived(
		data.kind === "ready" ? (data.request?.slug ?? null) : null
	);

	const currentRequest = $derived(
		data.kind === "ready" ? data.request : null
	);

	const query = $derived(data.kind === "ready" ? data.query : "");
	const draftOwner = $derived(data.kind === "ready" ? data.ownerKey : "");

	const searchResults = $derived(
		data.kind === "ready" ? data.searchResults : []
	);

	const existingProof = $derived(currentRequest?.proofFile ?? null);

	let companyMode = $state<CompanyMode>(initialCompanyMode);

	let selectedCompany = $state<VerifiedCompanyOption | null>(
		initialVerified
	);

	let confirmNewCompany = $state(false);

	let companyRegisteredName = $state(newInitial?.companyName ?? "");
	let companyIndustry = $state(newInitial?.companyIndustry ?? "");
	let companyAddressLine = $state(newInitial?.addressLine ?? "");
	let companyCity = $state(newInitial?.companyCity ?? "");
	let companyEmail = $state(newInitial?.companyContactEmail ?? "");
	let companyPhone = $state(newInitial?.companyContactPhone ?? "");
	let companyWebsite = $state(newInitial?.companyWebsite ?? "");
	let companyDescription = $state(newInitial?.companyDescription ?? "");

	let representativeFullName = $state(
		newInitial?.representative?.fullName ?? ""
	);

	let representativePosition = $state(
		newInitial?.representative?.position ?? ""
	);

	let representativeEmail = $state(
		newInitial?.representative?.email ?? ""
	);

	let representativePhone = $state(
		newInitial?.representative?.phoneNumber ?? ""
	);

	let positionTitle = $state(initialRequest?.positionTitle ?? "");
	let responsibilities = $state(initialRequest?.responsibilities ?? "");
	let workLocation = $state(initialRequest?.workLocation ?? "");
	let schedule = $state(initialRequest?.schedule ?? "");
	let expectedStartDate = $state(initialRequest?.expectedStartDate ?? "");
	let expectedEndDate = $state(initialRequest?.expectedEndDate ?? "");
	let allowance = $state(initialRequest?.allowance ?? "");
	let notes = $state(initialRequest?.notes ?? "");

	let supervisorName = $state(initialRequest?.supervisorName ?? "");
	let supervisorPosition = $state(initialRequest?.supervisorPosition ?? "");
	let supervisorEmail = $state(initialRequest?.supervisorEmail ?? "");
	let supervisorPhone = $state(initialRequest?.supervisorPhone ?? "");

	let supervisorDepartment = $state(
		initialRequest?.supervisorDepartment ?? ""
	);

	let supervisorAdditionalContact = $state(
		initialRequest?.supervisorAdditionalContact ?? ""
	);

	let evidenceType = $state<EvidenceType>(
		initialRequest?.evidenceType ?? "acceptance_letter"
	);

	let evidenceVersion = $state(initialRequest?.evidenceVersion ?? "");

	let queryInput = $derived(query);
	let hydrated = $state(false);
	let pending = $state<"step" | "documents" | "submit" | "discard" | "">("");
	let error = $state("");
	let fieldErrors = $state<Record<string, string>>({});
	let duplicateMatches = $state<DuplicateMatch[]>([]);
	let discardOpen = $state(false);
	let discardError = $state("");
	let lastIncomingCompany = initialVerified;

	const duplicateReasonLabels = {
		address: "same address",
		contact_email: "same business email",
		contact_phone: "same business phone",
		email_domain: "same email domain",
		name: "similar registered name",
	} satisfies Record<string, string>;

	const stepLabels = steps;

	const currentStep = $derived(
		stepLabels.find((item) => item.number === step) ?? stepLabels[0]
	);

	const stepSections = [
		"company",
		"internship",
		"supervisor",
		"documents",
	] as const;

	const sectionForStep = $derived(
		stepSections[step - 1] ?? "general"
	);

	const stepFeedback = $derived(
		currentRequest === null
			? []
			: currentRequest.feedback.filter(
					(entry) =>
						entry.sections.includes("general") ||
						entry.sections.includes(sectionForStep)
				)
	);

	const selectedCompanyName = $derived.by(() => {
		const verified = selectedCompany?.registeredName.trim() ?? "";
		const request = currentRequest?.companyName.trim() ?? "";
		const typed = companyRegisteredName.trim();
		const saved = newInitial?.companyName.trim() ?? "";

		return verified || request || typed || saved;
	});

	const selectedCompanyAddress = $derived.by(() => {
		if (companyMode === "verified") {
			return selectedCompany?.address ?? "";
		}

		const parts = [companyAddressLine.trim(), companyCity.trim()].filter(
			(value) => value.length > 0
		);

		return parts.join(", ");
	});

	const hasRepresentativeDetails = $derived(
		companyMode === "new" &&
			(representativeFullName.trim().length > 0 ||
				representativePosition.trim().length > 0)
	);

	const submitBlocked = $derived(
		pending !== "" ||
			requestSlug === null ||
			currentRequest === null ||
			currentRequest.status === "submitted" ||
			currentRequest.status === "under_review" ||
			currentRequest.status === "approved" ||
			currentRequest.status === "rejected" ||
			currentRequest.status === "withdrawn" ||
			currentRequest.status === "confirmed"
	);

	$effect(() => {
		if (data.kind !== "ready") {
			return;
		}

		const incoming = data.verifiedCompany;

		if (incoming !== null && incoming !== lastIncomingCompany) {
			lastIncomingCompany = incoming;
			companyMode = "verified";
			selectedCompany = incoming;
		}
	});

	$effect(() => {
		if (!hydrated) {
			return;
		}

		if (requestSlug !== null) {
			return;
		}

		const hasEntry =
			selectedCompany !== null ||
			confirmNewCompany ||
			companyMode === "verified" ||
			evidenceType !== "acceptance_letter" ||
			[
				allowance,
				companyAddressLine,
				companyCity,
				companyDescription,
				companyEmail,
				companyIndustry,
				companyPhone,
				companyRegisteredName,
				companyWebsite,
				evidenceVersion,
				expectedEndDate,
				expectedStartDate,
				notes,
				positionTitle,
				representativeEmail,
				representativeFullName,
				representativePhone,
				representativePosition,
				responsibilities,
				schedule,
				supervisorAdditionalContact,
				supervisorDepartment,
				supervisorEmail,
				supervisorName,
				supervisorPhone,
				supervisorPosition,
				workLocation,
			].some((value) => value.trim().length > 0);

		if (!hasEntry) {
			return;
		}

		const draft: LocalDraft = {
			allowance,
			companyAddressLine,
			companyCity,
			companyDescription,
			companyEmail,
			companyIndustry,
			companyMode,
			companyPhone,
			companyRegisteredName,
			companyWebsite,
			confirmNewCompany,
			evidenceType,
			evidenceVersion,
			expectedEndDate,
			expectedStartDate,
			notes,
			positionTitle,
			representativeEmail,
			representativeFullName,
			representativePhone,
			representativePosition,
			requestSlug,
			responsibilities,
			savedAt: Date.now(),
			schedule,
			selectedCompany,
			step: data.step,
			supervisorAdditionalContact,
			supervisorDepartment,
			supervisorEmail,
			supervisorName,
			supervisorPhone,
			supervisorPosition,
			workLocation,
		};

		saveLocalDraft(draftOwner, draft);
	});

	const pickDraftValue = (
		localNewer: boolean,
		serverValue: string,
		deviceValue: string
	) => {
		if (localNewer) {
			return deviceValue.trim().length > 0 ? deviceValue : serverValue;
		}

		return serverValue.trim().length > 0 ? serverValue : deviceValue;
	};

	const draftCompatible = (local: LocalDraft, currentSlug: string | null) =>
		currentSlug === null
			? local.requestSlug === null
			: local.requestSlug === null || local.requestSlug === currentSlug;

	const applyLocalDraftForNewRequest = (
		local: LocalDraft,
		ready: ExternalNewReadyData | null
	) => {
		const verifiedCompany = ready?.verifiedCompany ?? null;

		if (verifiedCompany === null) {
			({ companyMode, selectedCompany } = local);
		} else {
			companyMode = "verified";
			selectedCompany = verifiedCompany;
		}

		({
			allowance,
			companyAddressLine,
			companyCity,
			companyDescription,
			companyEmail,
			companyIndustry,
			companyPhone,
			companyRegisteredName,
			companyWebsite,
			confirmNewCompany,
			evidenceType,
			evidenceVersion,
			expectedEndDate,
			expectedStartDate,
			notes,
			positionTitle,
			representativeEmail,
			representativeFullName,
			representativePhone,
			representativePosition,
			responsibilities,
			schedule,
			supervisorAdditionalContact,
			supervisorDepartment,
			supervisorEmail,
			supervisorName,
			supervisorPhone,
			supervisorPosition,
			workLocation,
		} = local);
	};

	const applyLocalDraftForExistingRequest = (
		local: LocalDraft,
		request: ExternalRequestDetailView,
		ready: ExternalNewReadyData | null
	) => {
		const localNewer =
			local.requestSlug === request.slug &&
			local.savedAt > Date.parse(request.updatedAt);

		({ companyMode } = request);
		selectedCompany =
			request.companyMode === "verified"
				? (ready?.verifiedCompany ??
					request.verifiedCompany ??
					local.selectedCompany)
				: null;
		companyRegisteredName = pickDraftValue(
			localNewer,
			request.companyName,
			local.companyRegisteredName
		);
		companyIndustry = pickDraftValue(
			localNewer,
			request.companyIndustry,
			local.companyIndustry
		);
		companyAddressLine = pickDraftValue(
			localNewer,
			request.addressLine,
			local.companyAddressLine
		);
		companyCity = pickDraftValue(
			localNewer,
			request.companyCity,
			local.companyCity
		);
		companyEmail = pickDraftValue(
			localNewer,
			request.companyContactEmail,
			local.companyEmail
		);
		companyPhone = pickDraftValue(
			localNewer,
			request.companyContactPhone,
			local.companyPhone
		);
		companyWebsite = pickDraftValue(
			localNewer,
			request.companyWebsite ?? "",
			local.companyWebsite
		);
		companyDescription = pickDraftValue(
			localNewer,
			request.companyDescription ?? "",
			local.companyDescription
		);
		representativeFullName = pickDraftValue(
			localNewer,
			request.representative?.fullName ?? "",
			local.representativeFullName
		);
		representativePosition = pickDraftValue(
			localNewer,
			request.representative?.position ?? "",
			local.representativePosition
		);
		representativeEmail = pickDraftValue(
			localNewer,
			request.representative?.email ?? "",
			local.representativeEmail
		);
		representativePhone = pickDraftValue(
			localNewer,
			request.representative?.phoneNumber ?? "",
			local.representativePhone
		);
		positionTitle = pickDraftValue(
			localNewer,
			request.positionTitle,
			local.positionTitle
		);
		responsibilities = pickDraftValue(
			localNewer,
			request.responsibilities,
			local.responsibilities
		);
		workLocation = pickDraftValue(
			localNewer,
			request.workLocation,
			local.workLocation
		);
		schedule = pickDraftValue(localNewer, request.schedule, local.schedule);
		expectedStartDate = pickDraftValue(
			localNewer,
			request.expectedStartDate,
			local.expectedStartDate
		);
		expectedEndDate = pickDraftValue(
			localNewer,
			request.expectedEndDate,
			local.expectedEndDate
		);
		allowance = pickDraftValue(localNewer, request.allowance, local.allowance);
		notes = pickDraftValue(localNewer, request.notes, local.notes);
		supervisorName = pickDraftValue(
			localNewer,
			request.supervisorName,
			local.supervisorName
		);
		supervisorPosition = pickDraftValue(
			localNewer,
			request.supervisorPosition,
			local.supervisorPosition
		);
		supervisorEmail = pickDraftValue(
			localNewer,
			request.supervisorEmail,
			local.supervisorEmail
		);
		supervisorPhone = pickDraftValue(
			localNewer,
			request.supervisorPhone,
			local.supervisorPhone
		);
		supervisorDepartment = pickDraftValue(
			localNewer,
			request.supervisorDepartment,
			local.supervisorDepartment
		);
		supervisorAdditionalContact = pickDraftValue(
			localNewer,
			request.supervisorAdditionalContact,
			local.supervisorAdditionalContact
		);
		({ evidenceType } = request);
		evidenceVersion = pickDraftValue(
			localNewer,
			request.evidenceVersion,
			local.evidenceVersion
		);
		({ confirmNewCompany } = local);
	};

	onMount(async () => {
		const local = await loadLocalDraft(draftOwner);

		if (local !== null) {
			const ready = data.kind === "ready" ? data : null;
			const request = ready?.request ?? null;
			const currentSlug = request?.slug ?? null;

			if (draftCompatible(local, currentSlug)) {
				if (request === null) {
					applyLocalDraftForNewRequest(local, ready);
				} else {
					applyLocalDraftForExistingRequest(local, request, ready);
				}
			}
		}

		hydrated = true;
	});

	const applySubmitResult = async (
		result: ActionResult,
		update: () => Promise<void>,
		kind: "step" | "documents" | "submit" | "discard",
		clearOnSuccess: boolean
	) => {
		if (result.type === "failure") {
			const payload = Option.getOrNull(
				Schema.decodeUnknownOption(stepFailureSchema)(result.data)
			);

			error = payload?.error ?? "Could not save this step. Try again.";
			fieldErrors = payload?.fieldErrors ?? {};
			duplicateMatches = [...(payload?.duplicateMatches ?? [])];

			if (kind === "discard") {
				discardError = error;
			}

			pending = "";

			return;
		}

		if (result.type === "error") {
			error = "Could not save this step. Try again.";

			if (kind === "discard") {
				discardError = error;
			}

			pending = "";

			return;
		}

		if (clearOnSuccess) {
			clearLocalDraft(draftOwner);
		}

		if (kind === "discard") {
			discardOpen = false;
		}

		pending = "";
		await update();
	};

	const enhanceFor = (
		kind: "step" | "documents" | "submit" | "discard",
		clearOnSuccess = false
	) => {
		const submit: SubmitFunction = () => {
			pending = kind;
			error = "";
			fieldErrors = {};
			discardError = "";

			if (kind === "step") {
				duplicateMatches = [];
			}

			return async ({ result, update }) => {
				await applySubmitResult(result, update, kind, clearOnSuccess);
			};
		};

		return submit;
	};

	const fillFromRepresentative = () => {
		supervisorName = representativeFullName;
		supervisorPosition = representativePosition;
		supervisorEmail = representativeEmail;
		supervisorPhone = representativePhone;
	};

	const copyCompanyAddress = () => {
		workLocation = selectedCompanyAddress;
	};

	const discardLocal = () => {
		clearLocalDraft(draftOwner);
		discardOpen = false;
		window.location.assign("/student/external/new?step=1");
	};

	const step1Href = (slug: string) =>
		searchUrl({
			company: slug,
			query: queryInput,
			requestSlug,
			step: 1,
		});

	const formHiddenCreateFields = $derived.by(() => ({
		addressLine: companyAddressLine,
		allowance,
		businessEmail: companyEmail,
		businessPhone: companyPhone,
		cityMunicipality: companyCity,
		companyMode,
		companySlug: selectedCompany?.companyId ?? "",
		confirmNewCompany: confirmNewCompany ? "true" : "",
		description: companyDescription,
		expectedEndDate,
		expectedStartDate,
		industry: companyIndustry,
		notes,
		positionTitle,
		registeredName: companyRegisteredName,
		representativeEmail,
		representativeFullName,
		representativePhone,
		representativePosition,
		responsibilities,
		schedule,
		supervisorAdditionalContact,
		supervisorDepartment,
		supervisorEmail,
		supervisorName,
		supervisorPhone,
		supervisorPosition,
		website: companyWebsite,
		workLocation,
	}));
</script>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Register external internship"
		description="Company, internship, supervisor and acceptance evidence go through company verification and adviser review before confirmation."
	>
		<Button href="/student/external" variant="outline">
			<HugeiconsIcon
				icon={ArrowLeft01Icon}
				data-icon="inline-start"
				aria-hidden="true"
			/>
			Back to registrations
		</Button>
		{#if data.kind === "ready"}
			<AlertDialog.Root bind:open={discardOpen}>
				<AlertDialog.Trigger>
					{#snippet child({ props })}
						<Button type="button" variant="outline" {...props}>Discard draft</Button>
					{/snippet}
				</AlertDialog.Trigger>
				<AlertDialog.Content class="sm:max-w-md">
					<AlertDialog.Header>
						<AlertDialog.Title>Discard draft request</AlertDialog.Title>
						<AlertDialog.Description>
							{#if requestSlug !== null}
								This removes the draft request for
								{selectedCompanyName || "this company"} and clears the local draft on
								this device. The company and proof are removed from the active draft.
								This cannot be undone.
							{:else}
								This clears the private local draft saved in this browser. Nothing has
								been sent to the school yet.
							{/if}
						</AlertDialog.Description>
					</AlertDialog.Header>
					{#if requestSlug !== null}
						<form
							method="POST"
							action="?/discard"
							novalidate
							class="flex flex-col gap-4"
							use:enhance={enhanceFor("discard", true)}
						>
							<input type="hidden" name="requestId" value={requestSlug} />
							{#if discardError}
								<Alert.Root variant="destructive">
									<Alert.Description>{discardError}</Alert.Description>
								</Alert.Root>
							{/if}
							<div class="flex flex-wrap justify-end gap-2">
								<AlertDialog.Cancel
									type="button"
									variant="outline"
									disabled={pending === "discard"}
								>
									Cancel
								</AlertDialog.Cancel>
								<Button
									type="submit"
									variant="destructive"
									disabled={pending === "discard"}
									aria-busy={pending === "discard"}
								>
									{pending === "discard" ? "Discarding draft…" : "Discard draft"}
								</Button>
							</div>
						</form>
					{:else}
						<div class="flex flex-wrap justify-end gap-2">
							<AlertDialog.Cancel type="button" variant="outline">Cancel</AlertDialog.Cancel>
							<Button type="button" variant="destructive" onclick={discardLocal}>
								Discard local draft
							</Button>
						</div>
					{/if}
				</AlertDialog.Content>
			</AlertDialog.Root>
		{/if}
	</PageHeader>

	{#if data.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load the registration form"
			description={data.message}
			href={`/student/external/new?step=${data.step}`}
			actionLabel="Try again"
		/>
	{:else if data.kind === "blocked"}
		<Alert.Root>
			<HugeiconsIcon icon={MapPinIcon} aria-hidden="true" />
			<Alert.Title>New registration is blocked</Alert.Title>
			<Alert.Description>
				You already have an ongoing placement at {data.placement.companyName}
				({studentStatusLabel(data.placement.status)}). Your adviser handles initial
				requirements and deployment clearance. You can still read your registration
				history.
			</Alert.Description>
		</Alert.Root>
		<div class="flex flex-wrap gap-2">
			<Button href="/student/external" variant="outline">
				View registration history
			</Button>
			{#if data.request}
				<Button href={`/student/external/${encodeURIComponent(data.request.slug)}`}>
					Open current request
				</Button>
			{/if}
		</div>
	{:else}
		<div class="lg:hidden">
			<div class="rounded-xl border border-border bg-card p-4">
				<div class="flex items-center justify-between gap-3">
					<div>
						<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Step {step} of 5
						</p>
						<p class="mt-0.5 text-base font-semibold">{currentStep.label}</p>
					</div>
					<span class="font-mono text-sm text-muted-foreground">{step}/5</span>
				</div>
				<Progress value={step * 20} max={100} class="mt-3" />
				<p class="sr-only">Step {step} of 5 is current: {currentStep.label}.</p>
			</div>
		</div>

		<div class="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
			<aside class="hidden lg:block">
				<nav aria-label="Registration steps" class="sticky top-20">
					<ol class="flex flex-col gap-1">
						{#each stepLabels as item (item.number)}
							{@const active = step === item.number}
							<li>
								<a
									href={resolve(toAppPath(stepUrl(item.number, requestSlug)))}
									aria-current={active ? "step" : undefined}
									class={cn(
										"flex min-h-10 items-center gap-2.5 rounded-lg border px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
										active
											? "border-primary/30 bg-primary/5 font-semibold text-foreground"
											: "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
									)}
								>
									<span
										aria-hidden="true"
										class={cn(
											"grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold",
											active
												? "border-primary bg-primary text-primary-foreground"
												: "border-border text-muted-foreground"
										)}
									>
										{item.number}
									</span>
									<span class="min-w-0">
										{item.label}
										{#if active}
											<span class="block text-xs font-normal text-muted-foreground">
												Current step
											</span>
										{/if}
									</span>
								</a>
							</li>
						{/each}
					</ol>
				</nav>
			</aside>

			<div class="min-w-0">
				{#if error}
					<Alert.Root variant="destructive" class="mb-4">
						<Alert.Title>Could not save this step</Alert.Title>
						<Alert.Description>{error}</Alert.Description>
					</Alert.Root>
				{/if}

				{#if stepFeedback.length > 0}
					<Alert.Root class="mb-4 border-state-warning-ink/30 bg-state-warning-soft">
						<Alert.Title>Review feedback for this section</Alert.Title>
						<Alert.Description>
							{#each stepFeedback as entry, index (entry.source + index)}
								<span class="block">
									{entry.source === "adviser" ? "Adviser" : "Company Manager"}:
									{entry.message}
									<span class="block text-xs text-muted-foreground">
										Affected sections:
										{entry.sections
											.map((section) => feedbackSectionLabels[section] ?? section)
											.join(", ")}
									</span>
								</span>
							{/each}
						</Alert.Description>
					</Alert.Root>
				{/if}

				{#if step === 1}
					<div class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5">
						<div>
							<h2 class="text-lg font-semibold">Step 1 · Company</h2>
							<p class="mt-1 text-sm text-muted-foreground">
								Search verified companies first. Choose an existing verified company
								or propose a new one for Company Manager verification.
							</p>
						</div>

						<Field.Field>
							<Field.FieldLabel id="company-mode-label">Company source</Field.FieldLabel>
							<ToggleGroup.Root
								type="single"
								value={companyMode}
								onValueChange={(next) => {
									companyMode = next === "verified" ? "verified" : "new";
								}}
								variant="outline"
								spacing={2}
								class="w-full flex-wrap"
								aria-labelledby="company-mode-label"
							>
								<ToggleGroup.Item value="verified">Existing verified company</ToggleGroup.Item>
								<ToggleGroup.Item value="new">Propose a new company</ToggleGroup.Item>
							</ToggleGroup.Root>
						</Field.Field>

						{#if companyMode === "verified"}
							<div class="flex flex-col gap-3">
								<form
									method="GET"
									action="/student/external/new"
									novalidate
									class="flex flex-wrap items-end gap-2"
								>
									<input type="hidden" name="step" value="1" />
									{#if requestSlug}
										<input type="hidden" name="request" value={requestSlug} />
									{/if}
									<Field.Field class="min-w-52 flex-1">
										<Field.FieldLabel for="company-search-q">Search verified companies (optional)</Field.FieldLabel>
										<Input
											id="company-search-q"
											name="q"
											bind:value={queryInput}
											placeholder="Company, industry or location"
											class="h-10"
										/>
									</Field.Field>
									<Button type="submit" variant="outline" class="min-h-10">
										<HugeiconsIcon
											icon={Search01Icon}
											data-icon="inline-start"
											aria-hidden="true"
										/>
										Search
									</Button>
								</form>

								{#if selectedCompany}
									<div class="rounded-xl border border-primary/30 bg-primary/5 p-4">
										<div class="flex flex-wrap items-start gap-3">
											<EmployerMark name={selectedCompany.registeredName} />
											<div class="min-w-0 flex-1">
												<div class="flex flex-wrap items-center gap-2">
													<h3 class="text-base font-semibold">{selectedCompany.registeredName}</h3>
													<Badge variant="secondary">Verified company</Badge>
												</div>
												<p class="mt-0.5 text-sm text-muted-foreground">
													{selectedCompany.industry} · {selectedCompany.address}
												</p>
												{#if selectedCompany.description}
													<p class="mt-1 text-sm text-muted-foreground">
														{selectedCompany.description}
													</p>
												{/if}
												<p class="mt-2 text-xs text-muted-foreground">
													Approved details are read-only for reuse. Contact the Company
													Manager if a correction is needed.
												</p>
											</div>
										</div>
										<Button
											type="button"
											variant="outline"
											size="sm"
											class="mt-3"
											onclick={() => (selectedCompany = null)}
										>
											Choose a different company
										</Button>
									</div>
								{:else}
									<p class="text-sm text-muted-foreground">
										Search by company name, industry or location, then choose a verified
										company. You can also propose a new company if none matches.
									</p>
								{/if}

								{#if searchResults.length > 0}
									<div class="flex flex-col gap-2">
										<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
											Verified company matches
										</p>
										<ul class="flex flex-col gap-2">
											{#each searchResults as result (result.companyId)}
												<li>
													<div class="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border p-3">
														<div class="flex min-w-0 items-start gap-2.5">
															<EmployerMark name={result.registeredName} />
															<div class="min-w-0">
																<p class="font-medium">{result.registeredName}</p>
																<p class="text-sm text-muted-foreground">
																	{result.industry} · {result.address}
																</p>
															</div>
														</div>
														<Button
															href={step1Href(result.companyId)}
															variant="outline"
															size="sm"
														>
															Use this company
														</Button>
													</div>
												</li>
											{/each}
										</ul>
									</div>
								{:else if query.length > 0}
									<Alert.Root>
										<Alert.Title>No verified company matches found</Alert.Title>
										<Alert.Description>
											Switch to “Propose a new company” if the company is not in the
											verified directory.
										</Alert.Description>
									</Alert.Root>
								{/if}
							</div>

							<form
								method="POST"
								action="?/saveStep"
								novalidate
								class="flex flex-col gap-4 border-t border-border pt-4"
								use:enhance={enhanceFor("step")}
							>
								<input type="hidden" name="step" value="1" />
								<input type="hidden" name="request" value={requestSlug ?? ""} />
								<input type="hidden" name="companyMode" value="verified" />
								<input type="hidden" name="confirmNewCompany" value="" />
								{#if selectedCompany}
									<input
										type="hidden"
										name="companySlug"
										value={selectedCompany.companyId}
									/>
								{/if}
								<div class="flex flex-wrap items-center justify-between gap-3">
									<p class="text-xs text-muted-foreground">
										Step 1 of 5. Verified company details are reused read-only.
									</p>
									<div class="flex flex-wrap gap-2">
										{#if step > 1}
											<Button href={stepUrl(step - 1, requestSlug)} variant="outline">
												<HugeiconsIcon
													icon={ArrowLeft01Icon}
													data-icon="inline-start"
													aria-hidden="true"
												/>
												Back
											</Button>
										{/if}
										<Button
											type="submit"
											disabled={pending !== "" || selectedCompany === null}
											aria-busy={pending === "step"}
										>
											{pending === "step" ? "Saving company…" : "Save and continue"}
											<HugeiconsIcon
												icon={ArrowRight01Icon}
												data-icon="inline-end"
												aria-hidden="true"
											/>
										</Button>
									</div>
								</div>
							</form>
						{:else}
							<form
								method="POST"
								action="?/saveStep"
								novalidate
								class="flex flex-col gap-5"
								use:enhance={enhanceFor("step")}
							>
								<input type="hidden" name="step" value="1" />
								<input type="hidden" name="request" value={requestSlug ?? ""} />
								<input type="hidden" name="companyMode" value="new" />
								<input
									type="hidden"
									name="confirmNewCompany"
									value={confirmNewCompany ? "true" : ""}
								/>

								<Field.FieldGroup
									class="grid gap-4 sm:grid-cols-2"
									oninput={() => (confirmNewCompany = false)}
								>
									<Field.Field class="sm:col-span-2" data-invalid={fieldErrors["registeredName"] ? "true" : undefined}>
										<Field.FieldLabel for="external-registered-name">Registered company name</Field.FieldLabel>
										<Input
											id="external-registered-name"
											name="registeredName"
											bind:value={companyRegisteredName}
											aria-invalid={fieldErrors["registeredName"] ? "true" : undefined}
											maxlength={255}
										/>
										{#if fieldErrors["registeredName"]}
											<Field.FieldError>{fieldErrors["registeredName"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["industry"] ? "true" : undefined}>
										<Field.FieldLabel for="external-industry">Industry</Field.FieldLabel>
										<Input
											id="external-industry"
											name="industry"
											bind:value={companyIndustry}
											aria-invalid={fieldErrors["industry"] ? "true" : undefined}
											maxlength={100}
										/>
										{#if fieldErrors["industry"]}
											<Field.FieldError>{fieldErrors["industry"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["addressLine"] ? "true" : undefined}>
										<Field.FieldLabel for="external-address-line">Street address</Field.FieldLabel>
										<Input
											id="external-address-line"
											name="addressLine"
											bind:value={companyAddressLine}
											aria-invalid={fieldErrors["addressLine"] ? "true" : undefined}
											maxlength={200}
										/>
										{#if fieldErrors["addressLine"]}
											<Field.FieldError>{fieldErrors["addressLine"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["cityMunicipality"] ? "true" : undefined}>
										<Field.FieldLabel for="external-city">City or municipality</Field.FieldLabel>
										<Input
											id="external-city"
											name="cityMunicipality"
											bind:value={companyCity}
											aria-invalid={fieldErrors["cityMunicipality"] ? "true" : undefined}
											maxlength={100}
										/>
										{#if fieldErrors["cityMunicipality"]}
											<Field.FieldError>{fieldErrors["cityMunicipality"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["businessEmail"] ? "true" : undefined}>
										<Field.FieldLabel for="external-business-email">Business email address</Field.FieldLabel>
										<Input
											id="external-business-email"
											name="businessEmail"
											type="email"
											bind:value={companyEmail}
											aria-invalid={fieldErrors["businessEmail"] ? "true" : undefined}
											maxlength={254}
										/>
										{#if fieldErrors["businessEmail"]}
											<Field.FieldError>{fieldErrors["businessEmail"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["businessPhone"] ? "true" : undefined}>
										<Field.FieldLabel for="external-business-phone">Business phone number</Field.FieldLabel>
										<Input
											id="external-business-phone"
											name="businessPhone"
											type="tel"
											bind:value={companyPhone}
											aria-invalid={fieldErrors["businessPhone"] ? "true" : undefined}
											maxlength={30}
										/>
										{#if fieldErrors["businessPhone"]}
											<Field.FieldError>{fieldErrors["businessPhone"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["website"] ? "true" : undefined}>
										<Field.FieldLabel for="external-website">Website (optional)</Field.FieldLabel>
										<Input
											id="external-website"
											name="website"
											bind:value={companyWebsite}
											aria-invalid={fieldErrors["website"] ? "true" : undefined}
											maxlength={255}
										/>
										{#if fieldErrors["website"]}
											<Field.FieldError>{fieldErrors["website"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field class="sm:col-span-2" data-invalid={fieldErrors["description"] ? "true" : undefined}>
										<Field.FieldLabel for="external-description">Company description (optional)</Field.FieldLabel>
										<Textarea
											id="external-description"
											name="description"
											bind:value={companyDescription}
											aria-invalid={fieldErrors["description"] ? "true" : undefined}
											rows={3}
											maxlength={2000}
										/>
										{#if fieldErrors["description"]}
											<Field.FieldError>{fieldErrors["description"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field class="sm:col-span-2">
										<Separator />
									</Field.Field>
									<Field.Field class="sm:col-span-2">
										<h3 class="text-base font-semibold">Authorized company representative</h3>
										<Field.FieldDescription>
											Add a representative name, position and at least one contact
											channel: email or phone.
										</Field.FieldDescription>
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["representativeFullName"] ? "true" : undefined}>
										<Field.FieldLabel for="external-rep-name">Representative full name</Field.FieldLabel>
										<Input
											id="external-rep-name"
											name="representativeFullName"
											bind:value={representativeFullName}
											aria-invalid={fieldErrors["representativeFullName"] ? "true" : undefined}
											maxlength={150}
										/>
										{#if fieldErrors["representativeFullName"]}
											<Field.FieldError>{fieldErrors["representativeFullName"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["representativePosition"] ? "true" : undefined}>
										<Field.FieldLabel for="external-rep-position">Representative position</Field.FieldLabel>
										<Input
											id="external-rep-position"
											name="representativePosition"
											bind:value={representativePosition}
											aria-invalid={fieldErrors["representativePosition"] ? "true" : undefined}
											maxlength={100}
										/>
										{#if fieldErrors["representativePosition"]}
											<Field.FieldError>{fieldErrors["representativePosition"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["representativeEmail"] ? "true" : undefined}>
										<Field.FieldLabel for="external-rep-email">Representative email address (optional)</Field.FieldLabel>
										<Input
											id="external-rep-email"
											name="representativeEmail"
											type="email"
											bind:value={representativeEmail}
											aria-invalid={fieldErrors["representativeEmail"] ? "true" : undefined}
											maxlength={254}
										/>
										{#if fieldErrors["representativeEmail"]}
											<Field.FieldError>{fieldErrors["representativeEmail"]}</Field.FieldError>
										{/if}
									</Field.Field>
									<Field.Field data-invalid={fieldErrors["representativePhone"] ? "true" : undefined}>
										<Field.FieldLabel for="external-rep-phone">Representative phone number (optional)</Field.FieldLabel>
										<Input
											id="external-rep-phone"
											name="representativePhone"
											type="tel"
											bind:value={representativePhone}
											aria-invalid={fieldErrors["representativePhone"] ? "true" : undefined}
											maxlength={30}
										/>
										{#if fieldErrors["representativePhone"]}
											<Field.FieldError>{fieldErrors["representativePhone"]}</Field.FieldError>
										{/if}
									</Field.Field>
								</Field.FieldGroup>

								{#if duplicateMatches.length > 0}
									<Alert.Root class="border-state-warning-ink/30 bg-state-warning-soft">
										<Alert.Title>Possible duplicate company found</Alert.Title>
										<Alert.Description>
											A similar verified company already exists. Check the match before
											you continue. We never merge records automatically.
											<ul class="mt-2 flex flex-col gap-2">
												{#each duplicateMatches as match (match.companyId)}
													<li class="rounded-lg border border-border bg-card p-2.5 text-foreground">
														<p class="font-medium">{match.registeredName}</p>
														<p class="text-xs text-muted-foreground">
															{match.industry} · {match.address}
														</p>
														<p class="mt-1 text-xs">
															{match.reasons
																.map((reason) => duplicateReasonLabels[reason] ?? reason)
																.join(", ")}
														</p>
													</li>
												{/each}
											</ul>
										</Alert.Description>
									</Alert.Root>
									<Field.Field orientation="horizontal">
										<Checkbox.Root id="external-confirm-new-company" bind:checked={confirmNewCompany} />
										<Field.FieldLabel for="external-confirm-new-company" class="font-normal">
											Continue as a new company even though a verified match exists
										</Field.FieldLabel>
									</Field.Field>
								{/if}

								<div class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
									<p class="text-xs text-muted-foreground">
										Step 1 of 5. Your entries stay on this device until you upload proof.
									</p>
									<div class="flex flex-wrap gap-2">
										{#if step > 1}
											<Button href={stepUrl(step - 1, requestSlug)} variant="outline">
												<HugeiconsIcon
													icon={ArrowLeft01Icon}
													data-icon="inline-start"
													aria-hidden="true"
												/>
												Back
											</Button>
										{/if}
										<Button
											type="submit"
											disabled={pending !== ""}
											aria-busy={pending === "step"}
										>
											{pending === "step" ? "Saving company…" : "Save and continue"}
											<HugeiconsIcon
												icon={ArrowRight01Icon}
												data-icon="inline-end"
												aria-hidden="true"
											/>
										</Button>
									</div>
								</div>
							</form>
						{/if}
					</div>
				{:else if step === 2}
					<form
						method="POST"
						action="?/saveStep"
						novalidate
						class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5"
						use:enhance={enhanceFor("step")}
					>
						<input type="hidden" name="step" value="2" />
						<input type="hidden" name="request" value={requestSlug ?? ""} />
						<div>
							<h2 class="text-lg font-semibold">Step 2 · Internship</h2>
							<p class="mt-1 text-sm text-muted-foreground">
								Describe the role and onsite arrangement. Only deployment clearance
								establishes the official start.
							</p>
						</div>

						<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">
							<Field.Field class="sm:col-span-2" data-invalid={fieldErrors["positionTitle"] ? "true" : undefined}>
								<Field.FieldLabel for="external-position-title">Position title</Field.FieldLabel>
								<Input
									id="external-position-title"
									name="positionTitle"
									bind:value={positionTitle}
									aria-invalid={fieldErrors["positionTitle"] ? "true" : undefined}
									maxlength={200}
								/>
								{#if fieldErrors["positionTitle"]}
									<Field.FieldError>{fieldErrors["positionTitle"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field class="sm:col-span-2" data-invalid={fieldErrors["responsibilities"] ? "true" : undefined}>
								<Field.FieldLabel for="external-responsibilities">Responsibilities</Field.FieldLabel>
								<Textarea
									id="external-responsibilities"
									name="responsibilities"
									bind:value={responsibilities}
									aria-invalid={fieldErrors["responsibilities"] ? "true" : undefined}
									rows={4}
									maxlength={5000}
								/>
								{#if fieldErrors["responsibilities"]}
									<Field.FieldError>{fieldErrors["responsibilities"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["workLocation"] ? "true" : undefined}>
								<Field.FieldLabel for="external-work-location">Onsite work location</Field.FieldLabel>
								<div class="flex flex-col gap-2">
									<Input
										id="external-work-location"
										name="workLocation"
										bind:value={workLocation}
										aria-invalid={fieldErrors["workLocation"] ? "true" : undefined}
										maxlength={200}
									/>
									<Button
										type="button"
										variant="outline"
										size="sm"
										class="w-fit"
										disabled={selectedCompanyAddress.length === 0}
										onclick={copyCompanyAddress}
									>
										Use company address
									</Button>
								</div>
								{#if fieldErrors["workLocation"]}
									<Field.FieldError>{fieldErrors["workLocation"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for="external-work-arrangement">Work arrangement</Field.FieldLabel>
								<Input id="external-work-arrangement" value="Onsite" disabled />
								<Field.FieldDescription>
									This registration supports onsite internships only.
								</Field.FieldDescription>
							</Field.Field>
							<Field.Field class="sm:col-span-2" data-invalid={fieldErrors["schedule"] ? "true" : undefined}>
								<Field.FieldLabel for="external-schedule">Schedule</Field.FieldLabel>
								<Textarea
									id="external-schedule"
									name="schedule"
									bind:value={schedule}
									aria-invalid={fieldErrors["schedule"] ? "true" : undefined}
									rows={2}
									maxlength={500}
								/>
								{#if fieldErrors["schedule"]}
									<Field.FieldError>{fieldErrors["schedule"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["expectedStartDate"] ? "true" : undefined}>
								<Field.FieldLabel for="external-start-date">Expected start date (optional)</Field.FieldLabel>
								<Input
									id="external-start-date"
									name="expectedStartDate"
									type="date"
									bind:value={expectedStartDate}
									aria-invalid={fieldErrors["expectedStartDate"] ? "true" : undefined}
								/>
								{#if fieldErrors["expectedStartDate"]}
									<Field.FieldError>{fieldErrors["expectedStartDate"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["expectedEndDate"] ? "true" : undefined}>
								<Field.FieldLabel for="external-end-date">Expected end date (optional)</Field.FieldLabel>
								<Input
									id="external-end-date"
									name="expectedEndDate"
									type="date"
									bind:value={expectedEndDate}
									aria-invalid={fieldErrors["expectedEndDate"] ? "true" : undefined}
								/>
								{#if fieldErrors["expectedEndDate"]}
									<Field.FieldError>{fieldErrors["expectedEndDate"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["allowance"] ? "true" : undefined}>
								<Field.FieldLabel for="external-allowance">Allowance (optional)</Field.FieldLabel>
								<Input
									id="external-allowance"
									name="allowance"
									bind:value={allowance}
									aria-invalid={fieldErrors["allowance"] ? "true" : undefined}
									maxlength={120}
									placeholder="For example, ₱300 per day or unpaid"
								/>
								{#if fieldErrors["allowance"]}
									<Field.FieldError>{fieldErrors["allowance"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["notes"] ? "true" : undefined}>
								<Field.FieldLabel for="external-notes">Notes for the school (optional)</Field.FieldLabel>
								<Input
									id="external-notes"
									name="notes"
									bind:value={notes}
									aria-invalid={fieldErrors["notes"] ? "true" : undefined}
									maxlength={4000}
								/>
								{#if fieldErrors["notes"]}
									<Field.FieldError>{fieldErrors["notes"]}</Field.FieldError>
								{/if}
							</Field.Field>
						</Field.FieldGroup>

						<div class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
							<p class="text-xs text-muted-foreground">
								Step 2 of 5. Dates are proposed only; the school sets official dates
								after clearance.
							</p>
							<div class="flex flex-wrap gap-2">
								<Button href={stepUrl(1, requestSlug)} variant="outline">
									<HugeiconsIcon
										icon={ArrowLeft01Icon}
										data-icon="inline-start"
										aria-hidden="true"
									/>
									Back
								</Button>
								<Button type="submit" disabled={pending !== ""} aria-busy={pending === "step"}>
									{pending === "step" ? "Saving internship…" : "Save and continue"}
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										data-icon="inline-end"
										aria-hidden="true"
									/>
								</Button>
							</div>
						</div>
					</form>
				{:else if step === 3}
					<form
						method="POST"
						action="?/saveStep"
						novalidate
						class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5"
						use:enhance={enhanceFor("step")}
					>
						<input type="hidden" name="step" value="3" />
						<input type="hidden" name="request" value={requestSlug ?? ""} />
						<div>
							<h2 class="text-lg font-semibold">Step 3 · Supervisor</h2>
							<p class="mt-1 text-sm text-muted-foreground">
								Name the person who will supervise your work. Use the same-person
								shortcut when the representative also supervises you; all fields stay
								editable.
							</p>
						</div>

						<div class="flex flex-wrap items-center gap-2">
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={!hasRepresentativeDetails}
								onclick={fillFromRepresentative}
							>
								Use representative details
							</Button>
							<p class="text-xs text-muted-foreground">
								{#if hasRepresentativeDetails}
									Copies the representative name, position, email and phone into the
									supervisor fields.
								{:else}
									Representative details are available only when you propose a new
									company. Enter the supervisor directly.
								{/if}
							</p>
						</div>

						<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">
							<Field.Field data-invalid={fieldErrors["supervisorName"] ? "true" : undefined}>
								<Field.FieldLabel for="external-supervisor-name">Supervisor name</Field.FieldLabel>
								<Input
									id="external-supervisor-name"
									name="supervisorName"
									bind:value={supervisorName}
									aria-invalid={fieldErrors["supervisorName"] ? "true" : undefined}
									maxlength={150}
								/>
								{#if fieldErrors["supervisorName"]}
									<Field.FieldError>{fieldErrors["supervisorName"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["supervisorPosition"] ? "true" : undefined}>
								<Field.FieldLabel for="external-supervisor-position">Supervisor position</Field.FieldLabel>
								<Input
									id="external-supervisor-position"
									name="supervisorPosition"
									bind:value={supervisorPosition}
									aria-invalid={fieldErrors["supervisorPosition"] ? "true" : undefined}
									maxlength={100}
								/>
								{#if fieldErrors["supervisorPosition"]}
									<Field.FieldError>{fieldErrors["supervisorPosition"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["supervisorEmail"] ? "true" : undefined}>
								<Field.FieldLabel for="external-supervisor-email">Supervisor email address (optional)</Field.FieldLabel>
								<Input
									id="external-supervisor-email"
									name="supervisorEmail"
									type="email"
									bind:value={supervisorEmail}
									aria-invalid={fieldErrors["supervisorEmail"] ? "true" : undefined}
									maxlength={254}
								/>
								{#if fieldErrors["supervisorEmail"]}
									<Field.FieldError>{fieldErrors["supervisorEmail"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["supervisorPhone"] ? "true" : undefined}>
								<Field.FieldLabel for="external-supervisor-phone">Supervisor phone number (optional)</Field.FieldLabel>
								<Input
									id="external-supervisor-phone"
									name="supervisorPhone"
									type="tel"
									bind:value={supervisorPhone}
									aria-invalid={fieldErrors["supervisorPhone"] ? "true" : undefined}
									maxlength={30}
								/>
								{#if fieldErrors["supervisorPhone"]}
									<Field.FieldError>{fieldErrors["supervisorPhone"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field>
								<Field.FieldDescription>
									Add an email address or phone number for the supervisor. Other
									fields below are optional.
								</Field.FieldDescription>
							</Field.Field>
							<Field.Field />
							<Field.Field data-invalid={fieldErrors["supervisorDepartment"] ? "true" : undefined}>
								<Field.FieldLabel for="external-supervisor-department">Department (optional)</Field.FieldLabel>
								<Input
									id="external-supervisor-department"
									name="supervisorDepartment"
									bind:value={supervisorDepartment}
									aria-invalid={fieldErrors["supervisorDepartment"] ? "true" : undefined}
									maxlength={100}
								/>
								{#if fieldErrors["supervisorDepartment"]}
									<Field.FieldError>{fieldErrors["supervisorDepartment"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["supervisorAdditionalContact"] ? "true" : undefined}>
								<Field.FieldLabel for="external-supervisor-extra">Additional contact (optional)</Field.FieldLabel>
								<Input
									id="external-supervisor-extra"
									name="supervisorAdditionalContact"
									bind:value={supervisorAdditionalContact}
									aria-invalid={fieldErrors["supervisorAdditionalContact"] ? "true" : undefined}
									maxlength={200}
								/>
								{#if fieldErrors["supervisorAdditionalContact"]}
									<Field.FieldError>{fieldErrors["supervisorAdditionalContact"]}</Field.FieldError>
								{/if}
							</Field.Field>
						</Field.FieldGroup>

						<div class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
							<p class="text-xs text-muted-foreground">
								Step 3 of 5. Supervisor name, position and one contact channel are
								required before confirmation.
							</p>
							<div class="flex flex-wrap gap-2">
								<Button href={stepUrl(2, requestSlug)} variant="outline">
									<HugeiconsIcon
										icon={ArrowLeft01Icon}
										data-icon="inline-start"
										aria-hidden="true"
									/>
									Back
								</Button>
								<Button type="submit" disabled={pending !== ""} aria-busy={pending === "step"}>
									{pending === "step" ? "Saving supervisor…" : "Save and continue"}
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										data-icon="inline-end"
										aria-hidden="true"
									/>
								</Button>
							</div>
						</div>
					</form>
				{:else if step === 4}
					<form
						method="POST"
						action="?/saveDocuments"
						enctype="multipart/form-data"
						novalidate
						class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5"
						use:enhance={enhanceFor("documents", true)}
					>
						<input type="hidden" name="step" value="4" />
						<input type="hidden" name="request" value={requestSlug ?? ""} />
						{#each Object.entries(formHiddenCreateFields) as [name, value] (name)}
							<input type="hidden" {name} {value} />
						{/each}

						<div>
							<h2 class="text-lg font-semibold">Step 4 · Documents and proof</h2>
							<p class="mt-1 text-sm text-muted-foreground">
								Upload at least one school-approved acceptance document before
								submission. You can replace it before submission; earlier files stay
								in the version history.
							</p>
						</div>

						{#if existingProof}
							<div class="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
								<HugeiconsIcon icon={Upload01Icon} class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
								<div class="min-w-0">
									<p class="break-words text-sm font-medium">{existingProof.fileName}</p>
									<p class="text-xs text-muted-foreground">
										Current proof on file · {currentRequest?.evidenceVersion}
									</p>
								</div>
							</div>
						{/if}
						{#if currentRequest && currentRequest.proofVersions.length > 0}
							<div class="flex flex-col gap-2 rounded-xl border border-border p-3">
								<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
									Earlier proof versions
								</p>
								<ul class="flex flex-col gap-2">
									{#each currentRequest.proofVersions as version (version.fileSlug)}
										<li class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-2.5">
											<div class="min-w-0">
												<p class="break-words text-sm font-medium">{version.fileName}</p>
												<p class="text-xs text-muted-foreground">
													{version.evidenceTypeLabel} · {version.versionLabel}
												</p>
											</div>
											<Button
												href={`/student/external/${encodeURIComponent(currentRequest.slug)}/proof?file=${encodeURIComponent(version.fileSlug)}`}
												variant="outline"
												size="sm"
												aria-label={`Download earlier version ${version.versionLabel} of ${version.fileName}`}
												data-sveltekit-reload
											>
												Download
											</Button>
										</li>
									{/each}
								</ul>
							</div>
						{/if}

						<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">
							<Field.Field data-invalid={fieldErrors["evidenceType"] ? "true" : undefined}>
								<Field.FieldLabel for="external-evidence-type">Evidence type</Field.FieldLabel>
								<Select.Root
									type="single"
									name="evidenceType"
									bind:value={evidenceType}
									items={[...evidenceTypeOptions]}
								>
									<Select.Trigger
										id="external-evidence-type"
										class="h-10 w-full justify-between"
										aria-invalid={fieldErrors["evidenceType"] ? "true" : undefined}
									>
										<Select.Value placeholder="Choose evidence type" />
									</Select.Trigger>
									<Select.Content>
										<Select.Group>
											{#each evidenceTypeOptions as option (option.value)}
												<Select.Item value={option.value} label={option.label}>
													{option.label}
												</Select.Item>
											{/each}
										</Select.Group>
									</Select.Content>
								</Select.Root>
								{#if fieldErrors["evidenceType"]}
									<Field.FieldError>{fieldErrors["evidenceType"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field data-invalid={fieldErrors["evidenceVersion"] ? "true" : undefined}>
								<Field.FieldLabel for="external-evidence-version">Evidence version label</Field.FieldLabel>
								<Input
									id="external-evidence-version"
									name="evidenceVersion"
									bind:value={evidenceVersion}
									aria-invalid={fieldErrors["evidenceVersion"] ? "true" : undefined}
									maxlength={100}
									placeholder="For example, signed copy dated 1 Dec 2026"
								/>
								{#if fieldErrors["evidenceVersion"]}
									<Field.FieldError>{fieldErrors["evidenceVersion"]}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field class="sm:col-span-2" data-invalid={fieldErrors["proofFile"] ? "true" : undefined}>
								<Field.FieldLabel for="external-proof-file">
									Proof of acceptance file{existingProof ? " (optional)" : ""}
								</Field.FieldLabel>
								<Input
									id="external-proof-file"
									name="proofFile"
									type="file"
									accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
									aria-invalid={fieldErrors["proofFile"] ? "true" : undefined}
								/>
								<Field.FieldDescription>
									PDF, JPG or PNG up to 10 MB. {existingProof
										? "Leave empty to keep the current proof or upload a new version to replace it."
										: "Required before the draft can be sent for review."}
								</Field.FieldDescription>
								{#if fieldErrors["proofFile"]}
									<Field.FieldError>{fieldErrors["proofFile"]}</Field.FieldError>
								{/if}
							</Field.Field>
						</Field.FieldGroup>

						<div class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
							<p class="text-xs text-muted-foreground">
								Step 4 of 5. Uploading proof creates the private draft request tied to
								your account.
							</p>
							<div class="flex flex-wrap gap-2">
								<Button href={stepUrl(3, requestSlug)} variant="outline">
									<HugeiconsIcon
										icon={ArrowLeft01Icon}
										data-icon="inline-start"
										aria-hidden="true"
									/>
									Back
								</Button>
								<Button type="submit" disabled={pending !== ""} aria-busy={pending === "documents"}>
									{pending === "documents" ? "Uploading proof…" : "Save and continue"}
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										data-icon="inline-end"
										aria-hidden="true"
									/>
								</Button>
							</div>
						</div>
					</form>
				{:else}
					<div class="flex flex-col gap-4">
						{#if currentRequest === null}
							<Alert.Root>
								<Alert.Title>Proof of acceptance is needed before review</Alert.Title>
								<Alert.Description>
									The private draft starts after you upload an acceptance document in
									step 4. Go back to step 4 to upload proof and save the draft.
								</Alert.Description>
							</Alert.Root>
							<div>
								<Button href={stepUrl(4, requestSlug)} variant="outline">
									Back to documents
								</Button>
							</div>
						{:else}
							<div class="rounded-xl border border-border bg-card p-5">
								<div class="flex flex-wrap items-start justify-between gap-3">
									<div>
										<h2 class="text-lg font-semibold">Step 5 · Review and submit</h2>
										<p class="mt-1 text-sm text-muted-foreground">
											Check the details before review. Submitting locks these
											details; you can withdraw before confirmation.
										</p>
									</div>
									<StatusBadge
										label={externalStatusMeta(currentRequest.status).label}
										tone={externalStatusMeta(currentRequest.status).tone}
									/>
								</div>

								<dl class="mt-4 grid gap-4 sm:grid-cols-2">
									<div>
										<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
											Company source
										</dt>
										<dd class="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium">
											{companyModeLabel(currentRequest.companyMode)}
											<Badge variant="secondary">
												{companyStatusLabel(currentRequest.companyStatus)}
											</Badge>
										</dd>
										<p class="mt-1 text-xs text-muted-foreground">
											{companySourceLabel(currentRequest.companySource)} ·
											{companyReviewMeta(currentRequest.companyReviewStatus).label}
										</p>
									</div>
									<div>
										<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
											Company
										</dt>
										<dd class="mt-1 text-sm font-medium">{currentRequest.companyName}</dd>
										<p class="mt-0.5 text-sm text-muted-foreground">
											{currentRequest.companyIndustry} · {currentRequest.address}
										</p>
										{#if currentRequest.representative}
											<p class="mt-1 text-xs text-muted-foreground">
												Representative: {currentRequest.representative.fullName}
												{#if currentRequest.representative.position}
													· {currentRequest.representative.position}
												{/if}
											</p>
										{/if}
										<a
											href={resolve(toAppPath(stepUrl(1, currentRequest.slug)))}
											class="mt-2 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
										>
											Edit company
										</a>
									</div>
									<div>
										<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
											Internship
										</dt>
										<dd class="mt-1 text-sm font-medium">{currentRequest.positionTitle}</dd>
										<p class="mt-0.5 text-sm text-muted-foreground">
											{currentRequest.workLocation} · Onsite
										</p>
										<p class="mt-0.5 text-sm text-muted-foreground">
											{currentRequest.schedule}
										</p>
										<p class="mt-0.5 text-xs text-muted-foreground">
											Expected:
											{currentRequest.expectedStartDate
												? formatStudentDate(currentRequest.expectedStartDate)
												: "Not set"}
											to
											{currentRequest.expectedEndDate
												? formatStudentDate(currentRequest.expectedEndDate)
												: "Not set"}
											· Allowance: {currentRequest.allowance || "Not stated"}
										</p>
										<a
											href={resolve(toAppPath(stepUrl(2, currentRequest.slug)))}
											class="mt-2 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
										>
											Edit internship
										</a>
									</div>
									<div>
										<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
											Supervisor
										</dt>
										<dd class="mt-1 text-sm font-medium">{currentRequest.supervisorName}</dd>
										<p class="mt-0.5 text-sm text-muted-foreground">
											{currentRequest.supervisorPosition}
										</p>
										<p class="mt-0.5 text-sm text-muted-foreground">
											{currentRequest.supervisorContact}
										</p>
										{#if currentRequest.supervisorDepartment}
											<p class="mt-0.5 text-xs text-muted-foreground">
												Department: {currentRequest.supervisorDepartment}
											</p>
										{/if}
										<a
											href={resolve(toAppPath(stepUrl(3, currentRequest.slug)))}
											class="mt-2 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
										>
											Edit supervisor
										</a>
									</div>
									<div class="sm:col-span-2">
										<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
											Acceptance evidence
										</dt>
										<dd class="mt-1 text-sm font-medium">
											{currentRequest.evidenceTypeLabel} · {currentRequest.evidenceVersion}
										</dd>
										{#if currentRequest.proofFile}
											<p class="mt-0.5 break-words text-sm text-muted-foreground">
												{currentRequest.proofFile.fileName}
											</p>
										{/if}
										<a
											href={resolve(toAppPath(stepUrl(4, currentRequest.slug)))}
											class="mt-2 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
										>
											Edit documents and proof
										</a>
									</div>
								</dl>

								{#if currentRequest.feedback.length > 0}
									<Separator class="my-4" />
									<div>
										<h3 class="text-sm font-semibold">Reviewer feedback to address</h3>
										<ul class="mt-2 flex flex-col gap-2">
											{#each currentRequest.feedback as entry, index (entry.source + index)}
												<li class="rounded-lg border border-state-warning-ink/30 bg-state-warning-soft p-3 text-sm">
													<p class="font-medium">
														{entry.source === "adviser" ? "Adviser" : "Company Manager"}
													</p>
													<p class="mt-0.5">{entry.message}</p>
													<p class="mt-1 text-xs text-muted-foreground">
														Affected sections:
														{entry.sections
															.map((section) => feedbackSectionLabels[section] ?? section)
															.join(", ")}
													</p>
												</li>
											{/each}
										</ul>
									</div>
								{/if}
							</div>

							<form
								method="POST"
								action="?/submit"
								novalidate
								class="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
								use:enhance={enhanceFor("submit", true)}
							>
								<input type="hidden" name="request" value={currentRequest.slug} />
								{#if currentRequest.status === "needs_revision"}
									<Alert.Root class="border-state-warning-ink/30 bg-state-warning-soft">
										<Alert.Title>Resubmitting after changes</Alert.Title>
										<Alert.Description>
											Resubmitting resets the adviser review. If company details changed
											or the company is not verified, company verification starts
											again; unchanged verified companies go directly to adviser
											review.
										</Alert.Description>
									</Alert.Root>
								{/if}
								<div class="flex flex-wrap items-center justify-between gap-3">
									<p class="max-w-xl text-sm text-muted-foreground">
										No placement exists until you confirm after both reviews approve
										and you acknowledge the approved terms.
									</p>
									<div class="flex flex-wrap gap-2">
										<Button href={stepUrl(4, currentRequest.slug)} variant="outline">
											<HugeiconsIcon
												icon={ArrowLeft01Icon}
												data-icon="inline-start"
												aria-hidden="true"
											/>
											Back
										</Button>
										<Button
											type="submit"
											disabled={submitBlocked}
											aria-busy={pending === "submit"}
										>
											{pending === "submit" ? "Submitting request…" : "Submit for review"}
										</Button>
									</div>
								</div>
							</form>
						{/if}
					</div>
				{/if}

				{#if step < 5 && data.kind === "ready"}
					<p class="mt-4 text-xs text-muted-foreground">
						Need to start over? Use Discard draft. Entries stay in a private local
						draft on this device until proof upload creates a private server draft.
					</p>
				{/if}
			</div>
		</div>
	{/if}
</div>

