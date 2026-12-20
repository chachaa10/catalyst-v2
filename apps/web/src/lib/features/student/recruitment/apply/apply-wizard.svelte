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
	import { Option, Schema } from "effect";
	import { onMount, untrack } from "svelte";
	import type { SubmitFunction } from "$app/forms";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";
	import { cn } from "#lib/utils.js";

	import type { StudentDocumentRef } from "@catalyst-v2/core/applications";

	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";
	import type { ApplyPageData, ApplyStep } from "#lib/server/student/recruitment/apply/load.server.ts";
	import {
		clearApplyDraft,
		readApplyDraft,
		writeApplyDraft
	} from "./draft-store.ts";
	import StepDetails from "./step-details.svelte";
	import StepDocuments from "./step-documents.svelte";
	import StepReview from "./step-review.svelte";
	import { stepLabels } from "./view.ts";

	type Ready = Extract<ApplyPageData, { kind: "ready" }>;

	const submitFailureSchema = Schema.Struct({
		error: Schema.optional(Schema.String),
		fieldErrors: Schema.optional(Schema.Record(Schema.String, Schema.String)),
	});

	interface Props {
		data: Ready;
	}

	let { data }: Props = $props();

	const { context, copy, ownerKey, postingSlug } = untrack(() => data);
	const {posting} = context;

	let step = $state<ApplyStep>(untrack(() => data.step));
	let coverNote = $state("");
	let resumeId = $state(context.defaultResumeId ?? "");
	let endorsementId = $state(context.defaultEndorsementId ?? "");
	let resumeOptions = $state<StudentDocumentRef[]>([...context.documents.resumes]);

	let endorsementOptions = $state<StudentDocumentRef[]>([
		...context.documents.endorsements
	]);

	let consentChecked = $state(false);
	let sharingChecked = $state(false);
	let mounted = $state(false);
	let dirty = $state(false);
	let hasDraft = $state(false);
	let discardOpen = $state(false);
	let stepError = $state<string | null>(null);
	let formError = $state<string | null>(null);
	let fieldErrors = $state<Record<string, string>>({});
	let busy = $state(false);

	const chooseExisting = (
		value: string | null | undefined,
		options: StudentDocumentRef[]
	) => {
		if (value === null || value === undefined || value.length === 0) {
			return "";
		}

		return options.some((document) => document.id === value) ? value : "";
	};

	onMount(() => {
		const draft = readApplyDraft(ownerKey, postingSlug);

		if (draft !== null) {
			const {
				coverNote: savedCoverNote,
				endorsementDocumentId,
				resumeDocumentId,
				step: savedStep
			} = draft;

			hasDraft = true;
			coverNote = savedCoverNote;
			resumeId =
				chooseExisting(resumeDocumentId, resumeOptions) ||
				chooseExisting(context.defaultResumeId, resumeOptions);
			endorsementId =
				chooseExisting(endorsementDocumentId, endorsementOptions) ||
				chooseExisting(context.defaultEndorsementId, endorsementOptions);

			const explicitStep = new URLSearchParams(window.location.search).has("step");

			if (!explicitStep && savedStep !== step) {
				step = savedStep;
				void goto(resolve(toAppPath(`${window.location.pathname}?step=${step}`)), {
					replace: true,
					reset: false
				});
			}
		}

		mounted = true;
	});

	$effect(() => {
		const snapshot = { coverNote, endorsementId, resumeId, step };

		if (!mounted || !dirty) {
			return;
		}

		writeApplyDraft(ownerKey, {
			companyName: posting.companyName,
			coverNote: snapshot.coverNote,
			endorsementDocumentId: snapshot.endorsementId.length > 0 ? snapshot.endorsementId : null,
			postingSlug,
			resumeDocumentId: snapshot.resumeId.length > 0 ? snapshot.resumeId : null,
			role: posting.title,
			step: snapshot.step,
			updatedAt: new Date().toISOString()
		});
		hasDraft = true;
	});

	const markDirty = () => {
		dirty = true;
		stepError = null;
	};

	const selectedResume = $derived(
		resumeOptions.find((document) => document.id === resumeId) ?? null
	);

	const selectedEndorsement = $derived(
		endorsementOptions.find((document) => document.id === endorsementId) ?? null
	);

	const goToStep = (next: ApplyStep) => {
		step = next;
		dirty = true;
		stepError = null;
		void goto(resolve(toAppPath(`${window.location.pathname}?step=${next}`)), {
			replace: true,
			reset: false
		});
	};

	const continueToReview = () => {
		if (resumeId.length === 0 || endorsementId.length === 0) {
			stepError = "Choose a résumé and an endorsement letter before continuing.";

			return;
		}

		goToStep(3);
	};

	const handleUploaded = (document: StudentDocumentRef) => {
		if (document.type === "resume") {
			if (!resumeOptions.some((item) => item.id === document.id)) {
				resumeOptions = [document, ...resumeOptions];
			}

			resumeId = document.id;
		} else {
			if (!endorsementOptions.some((item) => item.id === document.id)) {
				endorsementOptions = [document, ...endorsementOptions];
			}

			endorsementId = document.id;
		}

		markDirty();
	};

	const discardDraft = () => {
		clearApplyDraft(ownerKey, postingSlug);
		dirty = false;
		coverNote = "";
		resumeId = context.defaultResumeId ?? "";
		endorsementId = context.defaultEndorsementId ?? "";
		step = 1;
		hasDraft = false;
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
				const payload = Option.getOrNull(
					Schema.decodeUnknownOption(submitFailureSchema)(result.data)
				);

				busy = false;
				formError =
					payload?.error ?? "We could not submit the application. Check the details and try again.";
				fieldErrors = payload?.fieldErrors ?? {};

				return;
			}

			if (result.type === "error") {
				busy = false;
				formError = "We could not submit the application. Try again.";

				return;
			}

			busy = false;
			clearApplyDraft(ownerKey, postingSlug);
			hasDraft = false;
			await update();
		};
	};
</script>

<div class="flex flex-col gap-5">
	<PageHeader title={`Apply to ${posting.companyName}`} description={`${posting.title} · ${posting.location}`}>
		<Button href={`/student/postings/${posting.slug}`} variant="ghost" size="sm">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to internship
		</Button>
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
				{posting.workArrangement} · Apply by {formatStudentDate(posting.deadline)}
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
			{#each context.blocked as problem (problem.code + problem.message)}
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
					error={fieldErrors["coverNote"] ?? null}
					onChange={markDirty}
					{posting}
					bind:coverNote
				/>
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
					documents={context.documents}
					error={stepError}
					onChange={markDirty}
					onUploaded={handleUploaded}
					bind:endorsementId
					{endorsementOptions}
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
				<input type="hidden" name="resumeDocumentId" value={resumeId} />
				<input type="hidden" name="endorsementDocumentId" value={endorsementId} />
				<input type="hidden" name="coverNote" value={coverNote} />

				{#if formError}
					<Alert.Root variant="destructive" class="mb-5">
						<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
						<Alert.Title>We could not submit the application</Alert.Title>
						<Alert.Description>{formError}</Alert.Description>
					</Alert.Root>
				{/if}

				<StepReview
					applicant={context.applicant}
					bind:consentChecked
					consentText={copy.consentText}
					{coverNote}
					endorsement={selectedEndorsement}
					endorsementError={fieldErrors["endorsementDocumentId"] ?? null}
					{fieldErrors}
					onEdit={goToStep}
					{posting}
					resume={selectedResume}
					resumeError={fieldErrors["resumeDocumentId"] ?? null}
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
			<AlertDialog.Footer>
				<AlertDialog.Cancel>Keep draft</AlertDialog.Cancel>
				<AlertDialog.Action variant="destructive" onclick={discardDraft}>
					Discard draft
				</AlertDialog.Action>
			</AlertDialog.Footer>
		</AlertDialog.Content>
	</AlertDialog.Root>
</div>
