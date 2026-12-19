<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import RequirementSidebar from "#lib/features/student/requirements/requirement-sidebar.svelte";
	import RequirementSubmitPanel from "#lib/features/student/requirements/requirement-submit-panel.svelte";
	import RequirementUploadForm from "#lib/features/student/requirements/requirement-upload-form.svelte";
	import RequirementVersions from "#lib/features/student/requirements/requirement-versions.svelte";
	import {
		isTerminalRequirementStatus,
		priorFeedbackLabel,
		submitSuccessMessage,
		terminalRequirementNotice,
		terminalRequirementTitle,
		uploadSuccessMessage,
	} from "#lib/features/student/requirements/display.ts";
	import type { RequirementDetailActionData } from "#lib/features/student/requirements/types.ts";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const detail = $derived(
		data.result.kind === "ready" ? data.result.value : null
	);
	const actionForm = $derived(form as unknown as RequirementDetailActionData);
	const uploadError = $derived(
		actionForm !== null &&
			"error" in actionForm &&
			actionForm.action === "upload"
			? actionForm.error
			: null
	);
	const uploadFieldErrors = $derived(
		actionForm !== null &&
			"error" in actionForm &&
			actionForm.action === "upload"
			? actionForm.fieldErrors
			: {}
	);
	const uploadResult = $derived(
		actionForm !== null && "upload" in actionForm ? actionForm.upload : null
	);
	const uploadSuccess = $derived(
		detail !== null && uploadResult !== null
			? uploadSuccessMessage(uploadResult, detail.name)
			: null
	);
	const uploadSuccessTitle = $derived(
		uploadResult?.statusKey === "needs_revision"
			? "Corrected file saved"
			: "Draft saved"
	);
	const submitError = $derived(
		actionForm !== null &&
			"error" in actionForm &&
			actionForm.action === "submit"
			? actionForm.error
			: null
	);
	const submitResult = $derived(
		actionForm !== null && "submission" in actionForm
			? actionForm.submission
			: null
	);
	const submitSuccess = $derived(
		detail !== null && submitResult !== null
			? submitSuccessMessage(
					{
						fileName: submitResult.fileName,
						isRevision: submitResult.isRevision,
						versionNo: submitResult.versionNo,
					},
					detail.name
				)
			: null
	);
	const submitSuccessTitle = $derived(
		submitResult?.isRevision ? "Revision submitted" : "Requirement submitted"
	);
	const placementClosed = $derived(
		detail !== null &&
			(detail.placement?.status === "completed" ||
				detail.placement?.status === "cancelled" ||
				detail.placement?.status === "terminated" ||
				(detail.lockedReason?.toLowerCase().includes("read-only") ?? false))
	);
	const terminalStatus = $derived(
		detail !== null && isTerminalRequirementStatus(detail.statusKey)
	);
	const showFeedback = $derived(
		detail !== null &&
			!terminalStatus &&
			(detail.feedback !== null ||
				detail.statusKey === "needs_revision" ||
				detail.statusKey === "rejected")
	);
	const feedbackTitle = $derived(
		detail?.statusKey === "approved"
			? "Approved by your adviser"
			: detail?.statusKey === "rejected"
				? "Adviser rejected this file"
				: detail?.statusKey === "needs_revision"
					? "Adviser requested changes"
					: "Adviser feedback"
	);
	const feedbackText = $derived.by(() => {
		if (detail === null) {
			return "";
		}

		if (detail.feedback !== null && detail.feedback.text.length > 0) {
			return detail.feedback.text;
		}

		if (detail.statusKey === "approved") {
			const reviewer = detail.feedback?.reviewerName;
			const reviewed = detail.feedback?.reviewedAt
				? formatStudentDateTime(detail.feedback.reviewedAt)
				: null;

			if (reviewer && reviewed) {
				return `Approved by ${reviewer} on ${reviewed}.`;
			}

			if (reviewer) {
				return `Approved by ${reviewer}.`;
			}

			if (reviewed) {
				return `Approved on ${reviewed}.`;
			}

			return "This file is approved.";
		}

		return "No reviewer comments were provided. Check the requested correction and upload a new file.";
	});
	const showFeedbackMeta = $derived(
		detail !== null &&
			detail.feedback !== null &&
			(Boolean(detail.feedback.reviewerName) ||
				detail.feedback.reviewedAt !== null) &&
			!(detail.statusKey === "approved" && detail.feedback.text.length === 0)
	);
	const feedbackNextStep = $derived.by(() => {
		if (detail === null) {
			return "";
		}

		if (detail.statusKey === "needs_revision") {
			if (detail.locked || placementClosed) {
				return placementClosed
					? "This placement is closed. Records are read-only."
					: (detail.lockedReason ?? "This requirement is not open for changes.");
			}

			if (!detail.canUpload && !detail.canSubmit) {
				return detail.lockedReason ?? "This requirement is not open for changes.";
			}

			return detail.replacementReady && detail.canSubmit
				? "The corrected file is uploaded. Submit the revision for adviser review."
				: "Upload the corrected file below, then submit the revision for adviser review.";
		}

		if (detail.statusKey === "rejected") {
			return "This file is final. Send a reasoned request through Help and requests if you need a correction.";
		}

		if (detail.statusKey === "approved") {
			return "This file is approved and stays unchanged when other documents are returned.";
		}

		if (detail.locked) {
			return placementClosed
				? "This placement is closed. Records are read-only."
				: (detail.lockedReason ?? "");
		}

		return "";
	});
</script>

<svelte:head>
	<title>{detail?.name ?? "Requirement"} · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<div>
		<Button href="/student/requirements" variant="ghost" class="min-h-11 -ms-2">
			<HugeiconsIcon
				icon={ArrowLeft01Icon}
				class="size-4"
				aria-hidden="true"
			/>
			Requirements
		</Button>
	</div>

	{#if data.result.kind === "error"}
		<PageHeader title="Requirement" description="Required document details." />
		<FeedbackState
			kind="error"
			title="We could not load this requirement"
			description={data.result.message}
			href={data.retryHref}
			actionLabel="Try again"
		/>
	{:else if detail}
		<PageHeader
			title={detail.name}
			description={`${detail.stageLabel} · ${detail.isRequired ? "Required" : "Optional"}`}
		/>

		<div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
			<div class="flex min-w-0 flex-col gap-6">
				<section
					class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5"
					aria-labelledby="requirement-instructions-heading"
				>
					<h2
						id="requirement-instructions-heading"
						class="text-lg font-semibold text-foreground"
					>
						Instructions
					</h2>
					{#if detail.instructions}
						<p class="text-sm leading-6 break-words whitespace-pre-line text-foreground">
							{detail.instructions}
						</p>
					{:else}
						<p class="text-sm text-muted-foreground">
							No extra instructions were provided. Follow the assigned template
							and your adviser's guidance.
						</p>
					{/if}
				</section>

				{#if terminalStatus}
					<Alert.Root id="feedback" class="scroll-mt-24">
						<Alert.Title>{terminalRequirementTitle(detail.statusKey)}</Alert.Title>
						<Alert.Description>
							<p>{terminalRequirementNotice(detail.statusKey)}</p>
							{#if detail.feedback !== null && detail.feedback.text.length > 0}
								<div class="mt-3 border-t border-border pt-3">
									<p
										class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
									>
										{priorFeedbackLabel(detail.statusKey)}
									</p>
									<p class="mt-1 break-words text-foreground">
										{detail.feedback.text}
									</p>
									{#if showFeedbackMeta}
										<p class="mt-1 text-xs">
											{#if detail.feedback?.reviewerName}
												{detail.feedback?.reviewerName}
											{/if}
											{#if detail.feedback?.reviewerName && detail.feedback?.reviewedAt}
												·
											{/if}
											{#if detail.feedback?.reviewedAt}
												{formatStudentDateTime(detail.feedback.reviewedAt)}
											{/if}
										</p>
									{/if}
								</div>
							{/if}
						</Alert.Description>
					</Alert.Root>
				{:else if detail.locked}
					<Alert.Root>
						<Alert.Title>This requirement is locked</Alert.Title>
						<Alert.Description>
							{detail.lockedReason ??
								"This requirement is not open for changes."}
						</Alert.Description>
					</Alert.Root>
				{/if}

				{#if showFeedback}
					<Alert.Root
						id="feedback"
						variant={detail.statusKey === "approved" ? "default" : "destructive"}
						class="scroll-mt-24"
					>
						<Alert.Title>{feedbackTitle}</Alert.Title>
						<Alert.Description>
							<p class="break-words">{feedbackText}</p>
							{#if showFeedbackMeta}
								<p class="mt-1 text-xs">
									{#if detail.feedback?.reviewerName}
										{detail.feedback?.reviewerName}
									{/if}
									{#if detail.feedback?.reviewerName && detail.feedback?.reviewedAt}
										·
									{/if}
									{#if detail.feedback?.reviewedAt}
										{formatStudentDateTime(detail.feedback.reviewedAt)}
									{/if}
								</p>
							{/if}
							{#if feedbackNextStep}
								<p class="mt-2 break-words">{feedbackNextStep}</p>
							{/if}
						</Alert.Description>
					</Alert.Root>
				{/if}

				{#if uploadError && !detail.canUpload}
					<Alert.Root variant="destructive">
						<Alert.Title>We could not save the file</Alert.Title>
						<Alert.Description>{uploadError}</Alert.Description>
					</Alert.Root>
				{/if}

				{#if detail.canUpload}
					<RequirementUploadForm
						{detail}
						error={uploadError}
						fieldErrors={uploadFieldErrors}
						success={uploadSuccess}
						successTitle={uploadSuccessTitle}
					/>
				{/if}

				<RequirementVersions {detail} />

				<RequirementSubmitPanel
					{detail}
					error={submitError}
					success={submitSuccess}
					successTitle={submitSuccessTitle}
				/>
			</div>

			<RequirementSidebar {detail} />
		</div>
	{/if}
</div>
