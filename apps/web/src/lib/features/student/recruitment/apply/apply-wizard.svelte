<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { enhance } from "$app/forms";
	import { goto } from "$app/navigation";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { onDestroy, untrack } from "svelte";
	import type { SubmitFunction } from "$app/forms";

	import {
		actionDataOf,
		actionDidSucceed,
		actionErrorOf,
		actionFieldErrorsOf,
		isActionRecord,
	} from "#lib/action-payload.ts";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";
	import { cn } from "#lib/utils.js";

	import type {
		StudentApplicationRequirement,
		StudentDocumentRef
	} from "@catalyst-v2/core/applications";

	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";
	import type { ApplyPageData, ApplyStep } from "#lib/server/student/recruitment/apply/load.server.ts";
	import StepDetails from "./step-details.svelte";
	import StepDocuments from "./step-documents.svelte";
	import StepReview from "./step-review.svelte";
	import { stepLabels } from "./view.ts";

	type Ready = Extract<ApplyPageData, { kind: "ready" }>;

	interface Props {
		data: Ready;
	}

	let { data }: Props = $props();

	const { context, copy, postingSlug } = untrack(() => data);
	const { posting } = context;
	const existingDraft = untrack(() => context.draft);

	const chooseExisting = (
		value: string | null | undefined,
		options: readonly StudentDocumentRef[]
	) => {
		if (value === null || value === undefined || value.length === 0) {
			return "";
		}

		return options.some((document) => document.id === value) ? value : "";
	};

	const chooseBranch = (value: string | null | undefined) => {
		if (!posting.branchBased) {
			return "";
		}

		if (
			value !== null &&
			value !== undefined &&
			context.branches.some((branch) => branch.id === value)
		) {
			return value;
		}

		return context.branches.find((branch) => branch.accepting)?.id ?? "";
	};

	const validRequirementFiles = (
		files: Readonly<Record<string, string>> | undefined
	) => {
		const valid: Record<string, string> = {};

		for (const requirement of context.checklist) {
			if (requirement.kind !== "additional_document") {
				continue;
			}

			const value = files?.[requirement.key];

			const found = context.documents.others.some(
				(document) => document.id === value
			);

			if (value !== undefined && found) {
				valid[requirement.key] = value;
			}
		}

		return valid;
	};

	let step = $state<ApplyStep>(untrack(() => data.step));
	let branchId = $state(chooseBranch(existingDraft?.branchId));
	let coverNote = $state(untrack(() => existingDraft?.coverNote ?? ""));

	let resumeId = $state(
		chooseExisting(existingDraft?.resumeDocumentId, context.documents.resumes) ||
			context.defaultResumeId ||
			""
	);

	let endorsementId = $state(
		chooseExisting(
			existingDraft?.endorsementDocumentId,
			context.documents.endorsements
		) ||
			context.defaultEndorsementId ||
			""
	);

	let requirementFiles = $state<Record<string, string>>(
		validRequirementFiles(existingDraft?.requirementFiles)
	);

	let resumeOptions = $state<StudentDocumentRef[]>([...context.documents.resumes]);

	let endorsementOptions = $state<StudentDocumentRef[]>([
		...context.documents.endorsements
	]);

	let otherOptions = $state<StudentDocumentRef[]>([...context.documents.others]);

	let consentChecked = $state(false);
	let sharingChecked = $state(false);
	let hasDraft = $state(existingDraft !== null);

	let draftStatus = $state<"error" | "idle" | "saved" | "saving">(
		existingDraft === null ? "idle" : "saved"
	);

	let discardOpen = $state(false);
	let discardBusy = $state(false);
	let discardError = $state<string | null>(null);
	let stepError = $state<string | null>(null);
	let formError = $state<string | null>(null);
	let fieldErrors = $state<Record<string, string>>({});
	let busy = $state(false);
	let saveTimer: ReturnType<typeof setTimeout> | undefined;

	onDestroy(() => {
		if (saveTimer !== undefined) {
			clearTimeout(saveTimer);
		}
	});

	const selectedResume = $derived(
		resumeOptions.find((document) => document.id === resumeId) ?? null
	);

	const selectedEndorsement = $derived(
		endorsementOptions.find((document) => document.id === endorsementId) ?? null
	);

	const selectedBranch = $derived(
		context.branches.find((branch) => branch.id === branchId) ?? null
	);

	const selectedDocumentFor = (requirement: StudentApplicationRequirement) => {
		if (requirement.kind === "resume") {
			return selectedResume;
		}

		if (requirement.kind === "endorsement_letter") {
			return selectedEndorsement;
		}

		const value = requirementFiles[requirement.key] ?? "";
		const found = otherOptions.find((document) => document.id === value);

		return found ?? null;
	};

	const selectedDocuments = $derived.by(() =>
		context.checklist.map((requirement) => ({
			document: selectedDocumentFor(requirement),
			requirement
		}))
	);

	const additionalRequirements = $derived(
		context.checklist.filter((item) => item.kind === "additional_document")
	);

	const draftBody = () => {
		const formData = new FormData();
		formData.set("postingId", postingSlug);
		formData.set("step", String(step));
		formData.set("coverNote", coverNote);

		if (branchId.length > 0) {
			formData.set("branchId", branchId);
		}

		if (resumeId.length > 0) {
			formData.set("resumeDocumentId", resumeId);
		}

		if (endorsementId.length > 0) {
			formData.set("endorsementDocumentId", endorsementId);
		}

		for (const requirement of additionalRequirements) {
			const value = requirementFiles[requirement.key] ?? "";

			if (value.length > 0) {
				formData.set(`requirementFile:${requirement.key}`, value);
			}
		}

		return formData;
	};

	const saveDraftNow = async () => {
		if (saveTimer !== undefined) {
			clearTimeout(saveTimer);
			saveTimer = undefined;
		}

		draftStatus = "saving";

		const response = await fetch(`${window.location.pathname}?/saveDraft`, {
			method: "POST",
			body: draftBody(),
			headers: { "x-sveltekit-action": "true" }
		}).catch(() => null);

		if (response === null) {
			draftStatus = "error";

			return;
		}

		const rawPayload: unknown = await response.json().catch(() => null);
		const payload = isActionRecord(rawPayload) ? rawPayload : undefined;
		const failed = !response.ok || !actionDidSucceed(payload);

		if (failed) {
			draftStatus = "error";

			return;
		}

		hasDraft = true;
		draftStatus = "saved";
	};

	const scheduleSave = () => {
		if (saveTimer !== undefined) {
			clearTimeout(saveTimer);
		}

		saveTimer = setTimeout(() => {
			saveTimer = undefined;
			void saveDraftNow();
		}, 500);
	};

	const markDirty = () => {
		stepError = null;
		scheduleSave();
	};

	const goToStep = (next: ApplyStep) => {
		step = next;
		markDirty();
		void goto(resolve(toAppPath(`${window.location.pathname}?step=${next}`)), {
			replace: true,
			reset: false
		});
	};

	const continueToReview = () => {
		const missing = selectedDocuments.find((item) => item.document === null);

		if (missing !== undefined) {
			stepError = `Choose ${missing.requirement.label.toLowerCase()} before continuing.`;

			return;
		}

		goToStep(3);
	};

	const handleUploaded = (
		document: StudentDocumentRef,
		requirementKey: string | null
	) => {
		if (document.type === "resume") {
			if (!resumeOptions.some((item) => item.id === document.id)) {
				resumeOptions = [document, ...resumeOptions];
			}

			resumeId = document.id;
		} else if (document.type === "endorsement_letter") {
			if (!endorsementOptions.some((item) => item.id === document.id)) {
				endorsementOptions = [document, ...endorsementOptions];
			}

			endorsementId = document.id;
		} else {
			if (!otherOptions.some((item) => item.id === document.id)) {
				otherOptions = [document, ...otherOptions];
			}

			if (requirementKey !== null) {
				requirementFiles = {
					...requirementFiles,
					[requirementKey]: document.id
				};
			}
		}

		markDirty();
	};

	const setRequirementFile = (key: string, value: string) => {
		requirementFiles = { ...requirementFiles, [key]: value };
		markDirty();
	};

	const discardDraft = async () => {
		if (discardBusy) {
			return;
		}

		discardBusy = true;
		discardError = null;
		const formData = new FormData();
		formData.set("postingId", postingSlug);

		const response = await fetch(`${window.location.pathname}?/discardDraft`, {
			method: "POST",
			body: formData,
			headers: { "x-sveltekit-action": "true" }
		}).catch(() => null);

		if (response === null) {
			discardBusy = false;
			discardError = "Could not discard the draft. Try again.";

			return;
		}

		const rawPayload: unknown = await response.json().catch(() => null);
		const payload = isActionRecord(rawPayload) ? rawPayload : undefined;
		const actionData = actionDataOf(payload);
		const failed = !response.ok || !actionDidSucceed(payload);

		if (failed) {
			discardBusy = false;
			const discardFieldErrors = actionFieldErrorsOf(actionData);
			discardError =
				actionErrorOf(actionData) ??
				Object.values(discardFieldErrors)[0] ??
				"Could not discard the draft. Try again.";

			return;
		}

		if (saveTimer !== undefined) {
			clearTimeout(saveTimer);
			saveTimer = undefined;
		}

		coverNote = "";
		branchId = chooseBranch(null);
		resumeId = context.defaultResumeId ?? "";
		endorsementId = context.defaultEndorsementId ?? "";
		requirementFiles = {};
		step = 1;
		hasDraft = false;
		draftStatus = "idle";
		discardBusy = false;
		discardOpen = false;
		stepError = null;
		formError = null;
		fieldErrors = {};
		consentChecked = false;
		sharingChecked = false;
		actionToast({
			text: `${posting.companyName} — ${posting.title}. Saved draft removed. Uploaded files stay in your library.`,
			title: "Draft discarded",
			tone: "success"
		});
		void goto(resolve(toAppPath(`${window.location.pathname}?step=1`)), {
			replace: true,
			reset: false
		});
	};

	const submitHandler: SubmitFunction = () => {
		busy = true;
		formError = null;
		fieldErrors = {};

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload = isActionRecord(result.data)
					? result.data
					: undefined;

				busy = false;
				formError =
					actionErrorOf(payload) ??
					"We could not submit the application. Check the details and try again.";
				fieldErrors = actionFieldErrorsOf(payload);

				return;
			}

			if (result.type === "error") {
				busy = false;
				formError = "We could not submit the application. Try again.";

				return;
			}

			if (saveTimer !== undefined) {
				clearTimeout(saveTimer);
				saveTimer = undefined;
			}

			busy = false;
			hasDraft = false;
			draftStatus = "idle";
			await update();
		};
	};
</script>

<div class="flex flex-col gap-5">
	<PageHeader title={`Apply to ${posting.companyName}`} description={`${posting.title} · ${branchId.length > 0 ? (selectedBranch?.address ?? posting.location) : posting.location}`}>
		<Button href={`/student/postings/${posting.slug}`} variant="ghost" size="sm">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to internship
		</Button>
		{#if draftStatus === "saving"}
			<span class="text-xs text-muted-foreground" role="status">Saving draft…</span>
		{:else if draftStatus === "saved"}
			<span class="text-xs text-muted-foreground" role="status">Draft saved</span>
		{:else if draftStatus === "error"}
			<span class="text-xs text-destructive" role="alert">Could not save draft</span>
		{/if}
		{#if hasDraft}
			<Button type="button" variant="outline" size="sm" onclick={() => (discardOpen = true)}>
				Discard draft
			</Button>
		{/if}
	</PageHeader>

	<div class="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
		<EmployerMark name={posting.companyName} />
		<div class="min-w-0">
			<p class="text-[17px] leading-snug font-semibold text-foreground">{posting.title}</p>
			<p class="mt-0.5 text-sm text-muted-foreground">
				{posting.companyName} · {posting.companyIndustry}
			</p>
			<p class="mt-1 text-xs text-muted-foreground">
				{posting.workArrangement} · Apply by {formatStudentDate(selectedBranch?.cutoff?.slice(0, 10) ?? posting.deadline)}
			</p>
		</div>
	</div>

	{#if context.blocked.length > 0}
		<Alert.Root variant="destructive" tabindex={-1}>
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>You cannot apply to this posting yet</Alert.Title>
			<Alert.Description>
				Resolve the items below before submitting. The school rechecks every condition when you submit.
			</Alert.Description>
		</Alert.Root>
		<ul class="flex flex-col gap-3">
			{#each context.blocked as problem (problem.code)}
				<li class="rounded-xl border border-border bg-card p-4">
					<p class="text-sm font-medium text-foreground">{problem.message}</p>
					<p class="mt-1 text-sm leading-5 text-muted-foreground">{problem.nextStep}</p>
					{#if problem.href && problem.actionLabel}
						<Button href={problem.href} variant="outline" size="sm" class="mt-3">
							{problem.actionLabel}
						</Button>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		{#if context.warnings.length > 0}
			<Alert.Root>
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Documents still needed</Alert.Title>
				{#each context.warnings as warning (warning.code)}
					<Alert.Description>
						{warning.message} {warning.nextStep}
						{#if warning.href && warning.actionLabel}
							<div class="mt-2">
								<Button href={warning.href} variant="outline" size="sm" class="min-h-9">
									{warning.actionLabel}
								</Button>
							</div>
						{/if}
					</Alert.Description>
				{/each}
			</Alert.Root>
		{/if}

		<nav aria-label="Application steps">
			<ol class="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-border bg-card px-3 py-2">
				{#each stepLabels as item, index (item.step)}
					<li class="flex items-center gap-2">
						{#if index > 0}
							<span class="h-px w-4 bg-border" aria-hidden="true"></span>
						{/if}
						<span
							class={cn(
								"inline-flex h-9 items-center gap-2 border-b-2 px-1 text-sm",
								step === item.step
									? "border-primary font-semibold text-foreground"
									: step > item.step
										? "border-transparent text-foreground"
										: "border-transparent text-muted-foreground"
							)}
							aria-current={step === item.step ? "step" : undefined}
						>
							<span
								class={cn(
									"grid size-6 place-items-center rounded-full text-xs font-semibold",
									step === item.step
										? "bg-primary text-primary-foreground"
										: step > item.step
											? "bg-state-success-soft text-state-success-ink"
											: "bg-muted text-muted-foreground"
								)}
							>
								{item.step}
							</span>
							{item.label}
						</span>
					</li>
				{/each}
			</ol>
		</nav>

		{#if step === 1}
			<section class="rounded-xl border border-border bg-card p-4 sm:p-5" aria-label="Step 1 details">
				<StepDetails
					applicant={context.applicant}
					bind:branchId
					branches={context.branches}
					error={fieldErrors["coverNote"] ?? null}
					onChange={markDirty}
					{posting}
					bind:coverNote
				/>
				{#if fieldErrors["branchId"]}
					<p class="mt-3 flex items-start gap-1.5 text-sm text-destructive">
						<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						{fieldErrors["branchId"]}
					</p>
				{/if}
				<div class="mt-6 flex flex-wrap justify-between gap-2 border-t border-border pt-4">
					<Button href={`/student/postings/${posting.slug}`} variant="outline">
						Back to internship
					</Button>
					<Button type="button" onclick={() => goToStep(2)}>
						Continue to documents
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
					</Button>
				</div>
			</section>
		{:else if step === 2}
			<section class="rounded-xl border border-border bg-card p-4 sm:p-5" aria-label="Step 2 documents">
				<StepDocuments
					checklist={context.checklist}
					documents={context.documents}
					error={stepError}
					onChange={markDirty}
					onRequirementChange={setRequirementFile}
					onUploaded={handleUploaded}
					{otherOptions}
					bind:endorsementId
					{endorsementOptions}
					{requirementFiles}
					bind:resumeId
					{resumeOptions}
				/>
				<div class="mt-6 flex flex-wrap justify-between gap-2 border-t border-border pt-4">
					<Button type="button" variant="outline" onclick={() => goToStep(1)}>
						<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
						Back to details
					</Button>
					<Button type="button" onclick={continueToReview}>
						Continue to review
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
					</Button>
				</div>
			</section>
		{:else}
			<form
				method="POST"
				action="?/submit"
				novalidate
				class="rounded-xl border border-border bg-card p-4 sm:p-5"
				use:enhance={submitHandler}
			>
				<input type="hidden" name="postingId" value={posting.slug} />
				<input type="hidden" name="branchId" value={branchId} />
				<input type="hidden" name="resumeDocumentId" value={resumeId} />
				<input type="hidden" name="endorsementDocumentId" value={endorsementId} />
				<input type="hidden" name="coverNote" value={coverNote} />
				<input type="hidden" name="consent" value={consentChecked ? "true" : "false"} />
				<input type="hidden" name="sharingAcknowledged" value={sharingChecked ? "true" : "false"} />
				{#each additionalRequirements as requirement (requirement.key)}
					<input
						type="hidden"
						name={`requirementFile:${requirement.key}`}
						value={requirementFiles[requirement.key] ?? ""}
					/>
				{/each}

				{#if formError}
					<Alert.Root variant="destructive" class="mb-5">
						<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
						<Alert.Title>We could not submit the application</Alert.Title>
						<Alert.Description>{formError}</Alert.Description>
					</Alert.Root>
				{/if}

				<StepReview
					applicant={context.applicant}
					branch={selectedBranch}
					branchError={fieldErrors["branchId"] ?? null}
					bind:consentChecked
					consentText={copy.consentText}
					{coverNote}
					documents={selectedDocuments}
					{fieldErrors}
					onEdit={goToStep}
					{posting}
					recipient={context.recipient}
					bind:sharingChecked
					sharingText={copy.sharingAcknowledgmentText}
				/>

				<div class="mt-6 flex flex-wrap justify-between gap-2 border-t border-border pt-4">
					<Button type="button" variant="outline" onclick={() => goToStep(2)}>
						<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
						Back to documents
					</Button>
					<Button type="submit" disabled={busy} aria-busy={busy}>
						{#if busy}
							<Spinner data-icon="inline-start" />
						{:else}
							<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
						{/if}
						{busy ? "Submitting application…" : "Submit application"}
					</Button>
				</div>
			</form>
		{/if}
	{/if}

	<AlertDialog.Root bind:open={discardOpen}>
		<AlertDialog.Content class="max-w-md">
			<AlertDialog.Header>
				<AlertDialog.Title>Discard this draft?</AlertDialog.Title>
				<AlertDialog.Description>
					The saved step, message and document choices for {posting.companyName} — {posting.title} are removed. Uploaded files stay in your library.
				</AlertDialog.Description>
			</AlertDialog.Header>
			{#if discardError}
				<p class="px-6 text-sm text-destructive" role="alert">{discardError}</p>
			{/if}
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={discardBusy}>Keep draft</AlertDialog.Cancel>
				<AlertDialog.Action variant="destructive" disabled={discardBusy} aria-busy={discardBusy} onclick={discardDraft}>
					{discardBusy ? "Discarding draft…" : "Discard draft"}
				</AlertDialog.Action>
			</AlertDialog.Footer>
		</AlertDialog.Content>
	</AlertDialog.Root>
</div>
