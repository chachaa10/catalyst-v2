<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import Message02Icon from "@hugeicons/core-free-icons/Message02Icon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import {
		formatStudentDateTime,
	} from "#lib/features/student/format.ts";
	import { settle } from "#lib/settle.ts";

	import {
		fileSizeLabel,
		minuteLabel,
		reportStatusLabel,
	} from "./helpers.ts";
	import type { StudentWarWeekReady, WarActionData } from "./types.ts";

	interface Props {
		dirty: boolean;
		form: WarActionData | undefined;
		submitBusy?: boolean;
		week: StudentWarWeekReady;
	}

	let {
		dirty,
		form,
		submitBusy = $bindable(false),
		week,
	}: Props = $props();

	let acknowledged = $state(false);
	let lastWeekStart = $state(untrack(() => week.weekStart));

	$effect(() => {
		if (week.weekStart !== lastWeekStart) {
			lastWeekStart = week.weekStart;
			acknowledged = false;
		}
	});

	const error = $derived(
		form?.intent === "submit" && form.error !== undefined ? form.error : undefined
	);

	const fieldErrors = $derived(
		form?.intent === "submit" ? (form.fieldErrors ?? {}) : {}
	);

	const signedFileError = $derived(fieldErrors["signedFile"]);
	const acknowledgmentError = $derived(fieldErrors["acknowledgment"]);
	const timeRecordsError = $derived(fieldErrors["timeRecords"]);
	const submitted = $derived(form?.submitted);
	const supportingFile = $derived(week.report?.supportingFile ?? null);

	const returned = untrack(
		() => week.status === "needs_revision" || week.status === "rejected"
	);

	const savedFilledDays = $derived(
		week.days.filter(
			(day) => day.worked && (week.accomplishments[day.date] ?? "").trim().length > 0
		).length
	);

	const timeSummary = $derived.by(() => {
		if (week.workedDays === 0) {
			return "No time records for this week yet.";
		}

		if (week.allTimeRecordsDraft) {
			return "All time records for this week are still drafts. Submit them in Time records first.";
		}

		return `${week.workedDays} worked day${week.workedDays === 1 ? "" : "s"} with time records.`;
	});

	const submitLabel = $derived.by(() => {
		if (submitBusy) {
			return "Submitting signed report…";
		}

		if (returned) {
			return "Resubmit signed report";
		}

		return "Submit signed report";
	});

	const returnedTitle = $derived(
		week.status === "rejected" ? "Report rejected" : "Returned for revision"
	);

	const reviewer = $derived(week.placement.adviserName ?? "your adviser");
</script>

<Card.Root>
	<Card.Header>
		<div class="min-w-0">
			<Card.Title class="text-lg">Signed evidence and submission</Card.Title>
			<Card.Description>
				Print the weekly summary, collect your supervisor's signature, then upload the
				signed PDF with your accuracy acknowledgment. Your adviser reviews the package.
			</Card.Description>
		</div>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if submitted}
			<Alert.Root
				class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
			>
				<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
				<Alert.Title>{submitted.title}</Alert.Title>
				<Alert.Description class="text-foreground/80">
					<p>{submitted.text}</p>
					{#if submitted.changes.length > 0}
						<ul class="list-disc ps-4">
							{#each submitted.changes as change (change)}
								<li class="break-all">{change}</li>
							{/each}
						</ul>
					{/if}
				</Alert.Description>
			</Alert.Root>
		{/if}

		{#if !week.editable}
			{#if week.status === "submitted"}
				<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
					<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
					<Alert.Title>Waiting for adviser review</Alert.Title>
					<Alert.Description class="text-foreground/80">
						<p>
							{reviewer} holds the signed copy for review. The report is locked until it
							is returned with feedback or approved.
							{#if week.report?.submittedAt}
								Submitted {formatStudentDateTime(week.report.submittedAt)}.
							{/if}
						</p>
					</Alert.Description>
				</Alert.Root>
			{:else if week.status === "approved"}
				<Alert.Root
					class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
				>
					<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
					<Alert.Title>Approved for credit</Alert.Title>
					<Alert.Description class="text-foreground/80">
						<p>
							{reviewer} approved this week. Credited minutes:
							<span class="font-mono font-semibold tabular-nums">
								{week.creditedMinutes ?? 0} min ({minuteLabel(week.creditedMinutes ?? 0)})
							</span>.
							Approved reports are read-only.
							{#if week.report?.reviewedAt}
								Reviewed {formatStudentDateTime(week.report.reviewedAt)}.
							{/if}
						</p>
						{#if week.report?.reviewFeedback}
							<p class="mt-1">Adviser feedback: {week.report.reviewFeedback}</p>
						{/if}
					</Alert.Description>
				</Alert.Root>
			{:else if week.lockedReason}
				<Alert.Root>
					<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
					<Alert.Title>{reportStatusLabel(week.status)}</Alert.Title>
					<Alert.Description>{week.lockedReason}</Alert.Description>
				</Alert.Root>
			{/if}

			{#if supportingFile !== null}
				<div
					class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-3"
				>
					<div class="min-w-0">
						<p class="text-sm font-medium break-all">{supportingFile.fileName}</p>
						<p class="text-xs text-muted-foreground">
							Signed PDF · {fileSizeLabel(supportingFile.sizeBytes)}
							{#if supportingFile.checksumSha256}
								· SHA-256 {supportingFile.checksumSha256.slice(0, 12)}…
							{/if}
						</p>
					</div>
					<Button
						href={`/student/files/${supportingFile.documentId}`}
						variant="outline"
						size="sm"
						class="min-h-11"
					>
						<HugeiconsIcon icon={Download01Icon} data-icon="inline-start" aria-hidden="true" />
						Download signed PDF
					</Button>
				</div>
			{:else if week.status === "submitted"}
				<p class="text-xs text-muted-foreground">
					No signed file is linked to this earlier submission.
				</p>
			{/if}
		{:else}
			{#if returned}
				<Alert.Root
					class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink"
				>
					<HugeiconsIcon icon={Message02Icon} aria-hidden="true" />
					<Alert.Title>{returnedTitle}</Alert.Title>
					<Alert.Description class="text-foreground/80">
						<p>{week.report?.reviewFeedback ?? "Your adviser asked for changes."}</p>
						{#if week.report?.reviewedAt}
							<p class="mt-1 text-xs">
								{week.report.reviewedByName ?? reviewer} ·
								{formatStudentDateTime(week.report.reviewedAt)}
							</p>
						{/if}
						<p class="mt-1">
							Update the accomplishments if needed, save, print again, sign the updated
							summary, and upload a fresh signed PDF.
						</p>
					</Alert.Description>
				</Alert.Root>
			{/if}

			<div class="flex flex-col gap-1.5 text-sm">
				<p>
					<span class="text-muted-foreground">Arrival evidence:</span>
					{timeSummary}
				</p>
				<p>
					<span class="text-muted-foreground">Saved accomplishments:</span>
					{savedFilledDays} of {week.workedDays} worked day{week.workedDays === 1 ? "" : "s"}
					written.
				</p>
				{#if timeRecordsError}
					<p class="text-destructive" role="alert">{timeRecordsError}</p>
				{/if}
			</div>

			{#if dirty}
				<Alert.Root
					class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink"
				>
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Unsaved changes</Alert.Title>
					<Alert.Description class="text-foreground/80">
						Save the draft before printing or submitting. The signed PDF must match the
						saved version hash.
					</Alert.Description>
				</Alert.Root>
			{/if}

			<div class="rounded-lg border border-border bg-muted/40 px-3 py-3">
				<p class="text-xs font-medium text-muted-foreground">Current version hash</p>
				<p class="mt-1 font-mono text-xs break-all text-foreground select-all">
					{week.contentHash}
				</p>
				<p class="mt-1.5 text-xs text-muted-foreground">
					The printed summary and signed PDF must match this version. Material edits change
					the hash and require a new print and signature.
				</p>
			</div>

			{#if error}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Report not submitted</Alert.Title>
					<Alert.Description>{error}</Alert.Description>
				</Alert.Root>
			{/if}

			<form
				novalidate
				method="POST"
				enctype="multipart/form-data"
				action="?/submit"
				class="flex flex-col gap-4"
				use:enhance={() => {
					submitBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update({ reset: false }));
						submitBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				<input type="hidden" name="weekStart" value={week.weekStart} />
				<input type="hidden" name="contentHash" value={week.contentHash} />

				<Field.Field data-invalid={signedFileError !== undefined}>
					<Field.FieldLabel for="war-signed-file">Signed weekly report PDF</Field.FieldLabel>
					<Input
						id="war-signed-file"
						name="signedFile"
						type="file"
						accept=".pdf,application/pdf"
						class="min-h-11"
						aria-invalid={signedFileError !== undefined}
						aria-describedby="war-signed-file-help"
					/>
					<Field.FieldDescription id="war-signed-file-help">
						PDF only, up to 10 MB. Print the summary, collect your supervisor's signature,
						scan or photograph the signed copy, then upload it here.
					</Field.FieldDescription>
					{#if signedFileError}
						<Field.FieldError>{signedFileError}</Field.FieldError>
					{/if}
				</Field.Field>

				<div
					class="flex items-start gap-3 rounded-lg border px-3 py-3 {acknowledgmentError !==
					undefined
						? 'border-destructive/50'
						: 'border-border'}"
				>
					<Checkbox
						id="war-acknowledgment"
						name="acknowledgment"
						value="on"
						bind:checked={acknowledged}
						aria-invalid={acknowledgmentError !== undefined}
					/>
					<div class="flex min-w-0 flex-col gap-1">
						<Field.FieldLabel for="war-acknowledgment" class="font-normal">
							I confirm this report is accurate and matches the signed PDF I uploaded.
						</Field.FieldLabel>
						{#if acknowledgmentError}
							<Field.FieldError>{acknowledgmentError}</Field.FieldError>
						{/if}
					</div>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					<Button
						type="submit"
						class="min-h-11"
						disabled={submitBusy || dirty}
						aria-busy={submitBusy}
					>
						{#if submitBusy}
							<Spinner data-icon="inline-start" />
							{submitLabel}
						{:else}
							<HugeiconsIcon icon={Upload01Icon} data-icon="inline-start" aria-hidden="true" />
							{submitLabel}
						{/if}
					</Button>
					{#if dirty}
						<span class="text-xs text-muted-foreground">
							Save the draft first to enable submission.
						</span>
					{:else if week.status === "none"}
						<span class="text-xs text-muted-foreground">
							Save the draft first so the printed summary records your accomplishments.
						</span>
					{/if}
				</div>
			</form>
		{/if}
	</Card.Content>
</Card.Root>
