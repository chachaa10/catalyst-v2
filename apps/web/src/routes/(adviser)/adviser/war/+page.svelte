<script lang="ts">
	import { enhance } from "$app/forms";
	import { toast } from "svelte-sonner";
	import {
		actionFieldErrorsOf,
		actionStringOf,
		isActionArray,
		isActionRecord,
		isString,
	} from "#lib/action-payload.ts";
	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import WorkPages from "#lib/features/adviser/work-pages.svelte";
	import {
		formatAdviserDate,
		formatAdviserDateTime,
		weekRangeLabel,
	} from "#lib/features/adviser/work-records.ts";

	import type { ActionData, PageData } from "./$types";

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const loaded = $derived(await data.deferred);

	let selectedIds = $state<string[]>([]);
	let printedTotals = $state<Record<string, string>>({});
	let busyKey = $state("");
	let reopenRowId = $state<string | null>(null);
	let toasted = { message: "" };

	const formRecord = $derived(isActionRecord(form) ? form : undefined);
	const formAction = $derived(actionStringOf(formRecord?.["action"]));

	const formError = $derived(
		actionStringOf(formRecord?.["error"]) || undefined
	);

	const formMessage = $derived(
		actionStringOf(formRecord?.["message"]) || undefined
	);

	const formTarget = $derived(actionStringOf(formRecord?.["target"]));
	const fieldErrors = $derived(actionFieldErrorsOf(formRecord));

	const details = $derived(
		isActionArray(formRecord?.["details"])
			? formRecord["details"].filter(isString)
			: []
	);

	const visibleIds = $derived(new Set(loaded.rows.map((row) => row.id)));

	const selectedRows = $derived(
		selectedIds.filter((submissionId) => visibleIds.has(submissionId))
	);

	const fieldError = (name: string) => fieldErrors[name];

	const rowError = (submissionId: string, name: string) =>
		formAction === "decide" && formTarget === submissionId
			? fieldError(name)
			: undefined;

	const reopenError = (submissionId: string, name: string) =>
		formAction === "reopen" && formTarget === submissionId
			? fieldError(name)
			: undefined;

	const rowMessage = $derived(
		formAction === "decide" || formAction === "reopen" ? formMessage : undefined
	);

	const batchError = $derived(
		formAction === "decideBatch" ? formError : undefined
	);

	const batchMessage = $derived(
		formAction === "decideBatch" ? formMessage : undefined
	);

	const toggleSelected = (submissionId: string, checked: boolean) => {
		selectedIds = checked
			? [...selectedIds, submissionId]
			: selectedIds.filter((id) => id !== submissionId);
	};

	$effect(() => {
		if (
			formAction === "reopen" &&
			formMessage !== undefined &&
			formMessage.length > 0 &&
			toasted.message !== formMessage
		) {
			toasted.message = formMessage;
			toast.success(formMessage);
		}
	});
</script>

<svelte:head>
	<title>Weekly report queue · OJT Adviser · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Weekly report queue"
		description="Review submitted Sunday to Saturday weekly reports. Recording approves the week and establishes deployment from verified Week 1."
	>
		<Button href="/adviser/placements" variant="outline">Students and folders</Button>
		<Button href="/adviser/reviews" variant="outline">Review hub</Button>
	</PageHeader>

	{#if loaded.error}
		<FeedbackState
			kind="error"
			title={loaded.error}
			href="/adviser/war"
			actionLabel="Try again"
		/>
	{:else if loaded.rows.length === 0}
		<Card.Root>
			<Card.Content class="py-6 text-sm text-muted-foreground">
				No weekly reports are waiting for review.
			</Card.Content>
		</Card.Root>
	{:else}
		{#if rowMessage}
			<p
				role="status"
				class="rounded-md border border-success/40 bg-success-surface p-3 text-sm"
			>
				{rowMessage}
			</p>
		{/if}

		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Batch review</Card.Title>
				<Card.Description>
					Select the weeks to review together. Returned weeks need a reason of at least five
					characters. A printed total that does not match the structured record is returned
					for correction.
				</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				{#if batchError}
					<Alert.Root variant="destructive">
						<Alert.Title>That batch review did not complete</Alert.Title>
						<Alert.Description>{batchError}</Alert.Description>
					</Alert.Root>
				{/if}

				{#if batchMessage}
					<Alert.Root>
						<Alert.Title>Batch review finished</Alert.Title>
						<Alert.Description>{batchMessage}</Alert.Description>
						{#if details.length > 0}
							<ul class="mt-2 list-disc pl-4 text-sm">
								{#each details as line (line)}
									<li>{line}</li>
								{/each}
							</ul>
						{/if}
					</Alert.Root>
				{/if}

				<form
					method="POST"
					action="?/decideBatch"
					novalidate
					class="flex flex-col gap-3"
					use:enhance={() => {
						busyKey = "batch";

						return async ({ update }) => {
							try {
								await update({ reset: false });
							} finally {
								busyKey = "";
							}
						};
					}}
				>
					<Field.Field data-invalid={Boolean(fieldError("reason"))}>
						<Field.FieldLabel for="batch-reason">
							Reason (optional, required for return)
						</Field.FieldLabel>
						<Input
							id="batch-reason"
							name="reason"
							placeholder="Reason of at least five characters"
							aria-invalid={Boolean(fieldError("reason"))}
						/>
						{#if fieldError("reason")}
							<Field.FieldError>{fieldError("reason")}</Field.FieldError>
						{/if}
					</Field.Field>
					{#if fieldError("submissionIds")}
						<Field.FieldError>{fieldError("submissionIds")}</Field.FieldError>
					{/if}
					{#if fieldError("recordedMinutes")}
						<Field.FieldError>{fieldError("recordedMinutes")}</Field.FieldError>
					{/if}
					{#each selectedRows as selectedId (selectedId)}
						<input type="hidden" name="submissionIds" value={selectedId} />
						<input
							type="hidden"
							name={`recordedMinutes_${selectedId}`}
							value={printedTotals[selectedId] ?? ""}
						/>
					{/each}
					<div class="flex flex-wrap items-center gap-3">
						<Button
							type="submit"
							name="decision"
							value="record"
							disabled={busyKey !== ""}
							aria-busy={busyKey === "batch"}
						>
							{busyKey === "batch" ? "Reviewing selected…" : "Record selected"}
						</Button>
						<Button
							type="submit"
							name="decision"
							value="return"
							variant="outline"
							disabled={busyKey !== ""}
							aria-busy={busyKey === "batch"}
						>
							{busyKey === "batch" ? "Reviewing selected…" : "Return selected"}
						</Button>
					</div>
					{#if selectedRows.length > 0}
						<p class="text-sm text-muted-foreground">
							{selectedRows.length} report{selectedRows.length === 1 ? "" : "s"} selected.
						</p>
					{/if}
				</form>
			</Card.Content>
		</Card.Root>

		<div class="flex flex-col gap-4">
			{#each loaded.rows as row (row.id)}
				<div data-report-id={row.id}>
				<Card.Root>
					<Card.Content class="flex flex-col gap-4 p-4">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="flex items-start gap-3">
								<Checkbox
									id={`select-${row.id}`}
									checked={selectedIds.includes(row.id)}
									onCheckedChange={(checked) =>
										toggleSelected(row.id, checked === true)}
								/>
								<div>
									<Label class="font-medium" for={`select-${row.id}`}>
										{row.studentName}
									</Label>
									<p class="text-xs text-muted-foreground">
										{weekRangeLabel(row.weekStart)} · Revision {row.revision} · Submitted
										{formatAdviserDateTime(row.submittedAt)}
									</p>
									<div class="mt-1">
										<StatusBadge label={row.statusLabel} />
									</div>
								</div>
							</div>
							<Button
								href={`/adviser/placements/${row.placementSlug}`}
								size="sm"
								variant="outline"
							>
								Open student workspace
							</Button>
						</div>

						{#if formAction === "decide" && formTarget === row.id && formError}
							<p
								role="alert"
								class="rounded-md border border-destructive/40 p-3 text-sm"
							>
								{formError}
							</p>
						{/if}

						<Field.Field data-invalid={Boolean(rowError(row.id, "recordedMinutes"))}>
							<Field.FieldLabel for={`printed-total-${row.id}`}>
								Printed total minutes (optional)
							</Field.FieldLabel>
							<Input
								id={`printed-total-${row.id}`}
								type="number"
								min="0"
								step="1"
								bind:value={printedTotals[row.id]}
								aria-invalid={Boolean(rowError(row.id, "recordedMinutes"))}
							/>
							{#if rowError(row.id, "recordedMinutes")}
								<Field.FieldError>
									{rowError(row.id, "recordedMinutes")}
								</Field.FieldError>
							{/if}
						</Field.Field>

						<div class="flex flex-wrap gap-3">
							<form
								method="POST"
								action="?/decide"
								novalidate
								class="flex flex-wrap items-end gap-2"
								use:enhance={() => {
									busyKey = `decide-record-${row.id}`;

									return async ({ update }) => {
										try {
											await update({ reset: false });
										} finally {
											busyKey = "";
										}
									};
								}}
							>
								<input type="hidden" name="submissionId" value={row.id} />
								<input type="hidden" name="decision" value="record" />
								<input
									type="hidden"
									name="recordedMinutes"
									value={printedTotals[row.id] ?? ""}
								/>
								<Field.Field
									class="min-w-56 flex-1"
									data-invalid={Boolean(rowError(row.id, "reason"))}
								>
									<Field.FieldLabel for={`record-reason-${row.id}`}>
										Rest-day reason (optional)
									</Field.FieldLabel>
									<Input
										id={`record-reason-${row.id}`}
										name="reason"
										placeholder="Required when a rest day is missing"
										aria-invalid={Boolean(rowError(row.id, "reason"))}
									/>
									{#if rowError(row.id, "reason")}
										<Field.FieldError>{rowError(row.id, "reason")}</Field.FieldError>
									{/if}
								</Field.Field>
								<Button
									type="submit"
									size="sm"
									disabled={busyKey !== ""}
									aria-busy={busyKey === `decide-record-${row.id}`}
								>
									{busyKey === `decide-record-${row.id}`
										? "Recording week…"
										: "Record week"}
								</Button>
							</form>
							<form
								method="POST"
								action="?/decide"
								novalidate
								class="flex flex-wrap items-end gap-2"
								use:enhance={() => {
									busyKey = `decide-return-${row.id}`;

									return async ({ update }) => {
										try {
											await update({ reset: false });
										} finally {
											busyKey = "";
										}
									};
								}}
							>
								<input type="hidden" name="submissionId" value={row.id} />
								<input type="hidden" name="decision" value="return" />
								<Field.Field
									class="min-w-56 flex-1"
									data-invalid={Boolean(rowError(row.id, "reason"))}
								>
									<Field.FieldLabel for={`return-reason-${row.id}`}>
										Return reason
									</Field.FieldLabel>
									<Input
										id={`return-reason-${row.id}`}
										name="reason"
										placeholder="Explain the correction"
										aria-invalid={Boolean(rowError(row.id, "reason"))}
									/>
									{#if rowError(row.id, "reason")}
										<Field.FieldError>{rowError(row.id, "reason")}</Field.FieldError>
									{/if}
								</Field.Field>
								<Button
									type="submit"
									size="sm"
									variant="outline"
									disabled={busyKey !== ""}
									aria-busy={busyKey === `decide-return-${row.id}`}
								>
									{busyKey === `decide-return-${row.id}`
										? "Returning week…"
										: "Return week"}
								</Button>
							</form>
						</div>

						{#if row.canReopen}
							<div>
								<Button
									type="button"
									size="sm"
									variant="outline"
									onclick={() => {
										reopenRowId = row.id;
									}}
								>
									Reopen week
								</Button>
							</div>
							<ConfirmDialog
								action="?/reopen"
								cancelLabel="Cancel"
								description={`Reopen the week of ${formatAdviserDate(row.weekStart)}. The student must update changed content and sign again. Previous versions stay in the history.`}
								fields={{ submissionId: row.id }}
								onOpenChange={(open) => {
									if (!open) {
										reopenRowId = null;
									}
								}}
								onResult={async ({ close, result, update }) => {
									try {
										await update({ reset: false });

										if (result.type === "success") {
											close();
										}
									} finally {
										busyKey = "";
									}
								}}
								onSubmit={() => {
									busyKey = `reopen-${row.id}`;
								}}
								open={reopenRowId === row.id}
								pendingLabel="Reopening week…"
								submitLabel="Reopen week"
								title={`Reopen ${row.studentName}'s weekly report?`}
							>
								<Field.Field
									data-invalid={Boolean(reopenError(row.id, "reason"))}
								>
									<Field.FieldLabel for={`reopen-reason-${row.id}`}>
										Reopen reason
									</Field.FieldLabel>
									<Textarea
										id={`reopen-reason-${row.id}`}
										name="reason"
										rows={3}
										aria-invalid={Boolean(reopenError(row.id, "reason"))}
									/>
									{#if reopenError(row.id, "reason")}
										<Field.FieldError>
											{reopenError(row.id, "reason")}
										</Field.FieldError>
									{/if}
								</Field.Field>
								{#if formAction === "reopen" && formTarget === row.id && formError && !reopenError(row.id, "reason")}
									<p
										role="alert"
										class="rounded-md border border-destructive/40 p-3 text-sm"
									>
										{formError}
									</p>
								{/if}
							</ConfirmDialog>
						{/if}
					</Card.Content>
				</Card.Root>
				</div>
			{/each}
		</div>
	{/if}
	{#if loaded.pages}<WorkPages links={loaded.pages} label="Weekly report pages" />{/if}
</div>
