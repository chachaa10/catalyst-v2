<script lang="ts">
	import { enhance } from "$app/forms";
	import type { SubmitFunction } from "$app/forms";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import {
		actionDataOf,
		actionErrorOf,
		actionFieldErrorOf,
		actionStringOf,
		isActionArray,
		isActionRecord,
		isString,
	} from "#lib/action-payload.ts";
	import type { ActionRecord, ActionValue } from "#lib/action-payload.ts";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import { formatPhilippineDateTime } from "#lib/features/student/recruitment/shared/format.ts";

	import type {
		ApplicationsPageData,
		ApplicationsBulkResultView,
	} from "./types.ts";
	import {
		canStartReview,
		openIntake,
		outcomeLabel,
		outcomeTone,
		selectable,
	} from "./view.ts";

	interface Props {
		data: ApplicationsPageData;
		form?: unknown;
	}

	let { data, form }: Props = $props();

	let selected = $state<string[]>([]);
	let bulkOpen = $state(false);

	let bulkStatus = $state<"rejected" | "shortlisted" | "under_review">(
		"under_review"
	);

	let bulkReason = $state("");
	let bulkBusy = $state(false);
	let bulkLocalError = $state<string | null>(null);

	const stringOrNull = (value: ActionValue | undefined) =>
		isString(value) ? value : null;

	const bulkItemOf = (item: ActionValue | undefined) => {
		if (!isActionRecord(item)) {
			return null;
		}

		const result = actionStringOf(item["result"]);

		if (result !== "updated" && result !== "skipped") {
			return null;
		}

		const applicationId = actionStringOf(item["applicationId"]);

		if (applicationId.length === 0) {
			return null;
		}

		return {
			applicationId,
			currentOutcome: null,
			currentRecordVersion: null,
			outcome: stringOrNull(item["outcome"]),
			reason: stringOrNull(item["reason"]),
			result,
			studentName: stringOrNull(item["studentName"]),
		} satisfies ApplicationsBulkResultView;
	};

	const bulkResultsOf = (record: ActionRecord | undefined) => {
		if (record === undefined) {
			return null;
		}

		const rawBulk = record["bulk"];

		if (!isActionRecord(rawBulk)) {
			return null;
		}

		const rawResults = rawBulk["results"];

		if (!isActionArray(rawResults)) {
			return null;
		}

		return rawResults.flatMap((item) => {
			const parsed = bulkItemOf(item);

			return parsed === null ? [] : [parsed];
		});
	};

	const messageOf = (record: ActionRecord | undefined) => {
		const value = record?.["message"];

		return isString(value) ? value : "";
	};

	const formRecord = $derived(isActionRecord(form) ? form : undefined);
	const formError = $derived(actionErrorOf(formRecord));
	const bulkReasonError = $derived(actionFieldErrorOf(formRecord, "reason"));
	const bulk = $derived(bulkResultsOf(formRecord));

	const selectedIds = $derived(
		selected.flatMap((value) => {
			const [id] = value.split("|");

			return id !== undefined && id.length > 0 ? [id] : [];
		})
	);

	const compareHref = $derived(
		data.filters.postingId.length > 0 && selectedIds.length > 0 && selectedIds.length <= 3
			? `/company-representative/applications/compare?postingId=${encodeURIComponent(data.filters.postingId)}&${selectedIds
					.map((id) => `applicationId=${encodeURIComponent(id)}`)
					.join("&")}`
			: null
	);

	const canBulk = $derived(openIntake(data.selectedPosting));
	const formMessage = $derived(messageOf(formRecord));

	const selectedValues = $derived([...selected]);

	const enhanceBulk: SubmitFunction = () => {
		bulkBusy = true;
		bulkLocalError = null;

		return async ({ result, update }) => {
			if (result.type === "failure" || result.type === "error") {
				const payload =
					result.type === "failure" && isActionRecord(result.data)
						? actionDataOf(result.data)
						: undefined;

				if (result.type === "failure") {
					await update({ reset: false });
				}

				bulkBusy = false;
				bulkLocalError =
					actionErrorOf(payload) ??
					"Could not save the bulk review. Try again.";

				return;
			}

			bulkBusy = false;
			bulkOpen = false;
			selected = [];
			await update({ reset: false });
		};
	};

	const resetSelection = () => {
		selected = [];
	};
</script>

<div class="flex flex-col gap-6">
	<Card>
		<CardHeader>
			<h2 class="text-base font-semibold">Filter applications</h2>
		</CardHeader>
		<CardContent>
			<form method="GET" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
				<FormField class="gap-1.5 lg:col-span-2" id="application-search" label="Search" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="search"
							placeholder="Applicant, posting or company"
							value={data.filters.search}
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField class="gap-1.5" id="application-posting" label="Posting" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root
							type="single"
							name="postingId"
							value={data.filters.postingId || "all"}
							items={[
								{ label: "All postings", value: "all" },
								...data.postings.map((posting) => ({
									label: posting.title,
									value: posting.id,
								})),
							]}
						>
							<Select.Trigger
								{id}
								class="w-full"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="All postings" />
							</Select.Trigger>
							<Select.Content>
								<Select.Item value="all">All postings</Select.Item>
								{#each data.postings as posting (posting.id)}
									<Select.Item value={posting.id}>{posting.title}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>
				<FormField class="gap-1.5" id="application-outcome" label="Outcome" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root
							type="single"
							name="outcome"
							value={data.filters.outcome || "all"}
							items={[
								{ label: "All outcomes", value: "all" },
								{ label: "Submitted", value: "submitted" },
								{ label: "Under review", value: "under_review" },
								{ label: "Shortlisted", value: "shortlisted" },
								{ label: "Offer sent", value: "offered" },
								{ label: "Offer accepted", value: "offer_accepted" },
								{ label: "Offer declined", value: "offer_declined" },
								{ label: "Offer expired", value: "expired" },
								{ label: "Rejected", value: "rejected" },
								{ label: "Withdrawn", value: "withdrawn" },
								{ label: "Closed", value: "closed" },
							]}
						>
							<Select.Trigger
								{id}
								class="w-full"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="All outcomes" />
							</Select.Trigger>
							<Select.Content>
								<Select.Item value="all">All outcomes</Select.Item>
								<Select.Item value="submitted">Submitted</Select.Item>
								<Select.Item value="under_review">Under review</Select.Item>
								<Select.Item value="shortlisted">Shortlisted</Select.Item>
								<Select.Item value="offered">Offer sent</Select.Item>
								<Select.Item value="offer_accepted">Offer accepted</Select.Item>
								<Select.Item value="offer_declined">Offer declined</Select.Item>
								<Select.Item value="expired">Offer expired</Select.Item>
								<Select.Item value="rejected">Rejected</Select.Item>
								<Select.Item value="withdrawn">Withdrawn</Select.Item>
								<Select.Item value="closed">Closed</Select.Item>
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>
				<FormField class="gap-1.5" id="application-read" label="Read state" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root
							type="single"
							name="read"
							value={data.filters.read || "all"}
							items={[
								{ label: "All", value: "all" },
								{ label: "Unread", value: "unread" },
								{ label: "Read", value: "read" },
							]}
						>
							<Select.Trigger
								{id}
								class="w-full"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="All" />
							</Select.Trigger>
							<Select.Content>
								<Select.Item value="all">All</Select.Item>
								<Select.Item value="unread">Unread</Select.Item>
								<Select.Item value="read">Read</Select.Item>
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>
				<div class="flex items-end gap-2">
					<Button type="submit">Apply filters</Button>
					<Button href="/company-representative/applications" variant="ghost">Clear</Button>
				</div>
			</form>
		</CardContent>
	</Card>

	{#if formError}
		<Alert.Root variant="destructive">
			<Alert.Title>Action not completed</Alert.Title>
			<Alert.Description>{formError}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if bulk !== null}
		<Alert.Root>
			<Alert.Title>{formMessage || "Bulk review results"}</Alert.Title>
			<Alert.Description>
				<ul class="mt-2 flex flex-col gap-1.5 text-sm">
					{#each bulk as item (item.applicationId)}
						<li>
							{item.result === "updated" ? "Updated" : "Skipped"}:
							{item.studentName ?? item.applicationId} —
							{#if item.result === "updated"}
								now {outcomeLabel(item.outcome ?? "")}
							{:else}
								{item.reason ?? "not eligible"}
							{/if}
						</li>
					{/each}
				</ul>
			</Alert.Description>
		</Alert.Root>
	{/if}

	{#if data.selectedPosting !== null}
		<Card>
			<CardHeader>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<h2 class="text-base font-semibold">{data.selectedPosting.title}</h2>
						<p class="text-sm text-muted-foreground">
							{data.selectedPosting.companyName} · {data.items.length} attempt{data.items.length === 1 ? "" : "s"}
						</p>
					</div>
					<div class="flex flex-wrap items-center gap-2">
						<Button
							href={`/company-representative/postings/${data.selectedPosting.id}`}
							variant="outline"
							size="sm"
						>
							Open posting
						</Button>
						<Button href={`/company-representative/applications/compare?postingId=${encodeURIComponent(data.selectedPosting.id)}`} variant="outline" size="sm">
							Compare candidates
						</Button>
					</div>
				</div>
			</CardHeader>
			<CardContent class="flex flex-wrap items-center gap-2">
				{#if !canBulk}
					<p class="text-sm text-muted-foreground">
						Bulk decisions are available only during open intake. Resolve remaining applications one at a time.
					</p>
				{:else}
					<p class="text-sm text-muted-foreground">
						Select applications, then start review, shortlist or reject with a reason. Changes after selection are skipped and never applied silently.
					</p>
				{/if}
				{#if selected.length > 0}
					<Button type="button" variant="ghost" size="sm" onclick={resetSelection}>
						Clear selection ({selected.length})
					</Button>
				{/if}
				{#if compareHref !== null}
					<Button href={compareHref} variant="outline" size="sm">
						Compare selected ({selectedIds.length})
					</Button>
				{:else if selected.length > 3}
					<p class="text-sm text-muted-foreground">Choose up to 3 candidates to compare.</p>
				{/if}
				{#if canBulk}
					<Dialog.Root bind:open={bulkOpen}>
						<Dialog.Trigger>
							{#snippet child({ props })}
								<Button {...props} type="button" disabled={selected.length === 0} class="min-h-9">
									Bulk decision ({selected.length})
								</Button>
							{/snippet}
						</Dialog.Trigger>
						<Dialog.Content class="max-w-lg">
							<Dialog.Header>
								<Dialog.Title>Confirm bulk decision</Dialog.Title>
								<Dialog.Description>
									Apply one action to {selected.length} selected application{selected.length === 1 ? "" : "s"}. Records that changed after selection are skipped with a persistent result.
								</Dialog.Description>
							</Dialog.Header>
							<form method="POST" action="?/bulk" class="mt-4 flex flex-col gap-4" use:enhance={enhanceBulk}>
								<input type="hidden" name="postingId" value={data.filters.postingId} />
								{#each selectedValues as value (value)}
									<input type="hidden" name="selected" {value} />
								{/each}
								{#if bulkLocalError}
									<Alert.Root variant="destructive">
										<Alert.Title>Bulk decision not completed</Alert.Title>
										<Alert.Description>{bulkLocalError}</Alert.Description>
									</Alert.Root>
								{/if}
								<FormField id="bulk-status" label="Decision">
									{#snippet children({ ariaInvalid, describedBy, id })}
										<Select.Root
											type="single"
											name="status"
											bind:value={bulkStatus}
											items={[
												{ label: "Start review", value: "under_review" },
												{ label: "Shortlist", value: "shortlisted" },
												{ label: "Reject with reason", value: "rejected" },
											]}
										>
											<Select.Trigger
												{id}
												class="w-full"
												aria-invalid={ariaInvalid}
												aria-describedby={describedBy}
											>
												<Select.Value placeholder="Choose a decision" />
											</Select.Trigger>
											<Select.Content>
												<Select.Item value="under_review">Start review</Select.Item>
												<Select.Item value="shortlisted">Shortlist</Select.Item>
												<Select.Item value="rejected">Reject with reason</Select.Item>
											</Select.Content>
										</Select.Root>
									{/snippet}
								</FormField>
								<FormField
									error={bulkReasonError}
									hint={bulkStatus === "rejected"
										? "Write a respectful reason the student can read. Use factual, role-related wording."
										: undefined}
									id="bulk-reason"
									label={bulkStatus === "rejected"
										? "Rejection reason"
										: "Note for the record"}
									optional={bulkStatus !== "rejected"}
								>
									{#snippet children({ ariaInvalid, describedBy, id })}
										<Textarea
											{id}
											name="reason"
											rows={3}
											maxlength={500}
											required={bulkStatus === "rejected"}
											bind:value={bulkReason}
											aria-invalid={ariaInvalid}
											aria-describedby={describedBy}
										/>
									{/snippet}
								</FormField>
								<div class="flex flex-wrap justify-end gap-2">
									<Dialog.Close>
										{#snippet child({ props })}
											<Button {...props} type="button" variant="outline" disabled={bulkBusy}>
												Cancel
											</Button>
										{/snippet}
									</Dialog.Close>
									<Button type="submit" disabled={bulkBusy} aria-busy={bulkBusy}>
										{#if bulkBusy}
											<Spinner data-icon="inline-start" />
										{/if}
										{bulkBusy ? "Saving decisions…" : "Apply bulk decision"}
									</Button>
								</div>
							</form>
						</Dialog.Content>
					</Dialog.Root>
				{/if}
			</CardContent>
		</Card>
	{/if}

	{#if data.items.length === 0}
		<Card>
			<CardContent class="py-8 text-sm text-muted-foreground">
				No applications match these filters. Try clearing the filters or choosing another posting.
			</CardContent>
		</Card>
	{:else}
		<ul class="flex flex-col gap-3">
			{#each data.items as item (item.applicationId)}
				{@const checkboxValue = `${item.applicationId}|${item.outcome}|${item.recordVersion}`}
				<li class="rounded-xl border border-border bg-card p-4">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="flex min-w-0 items-start gap-3">
							{#if canBulk || selected.length > 0}
								<input
									type="checkbox"
									class="mt-1 size-4 rounded border-border"
									aria-label={`Select ${item.studentName}`}
									value={checkboxValue}
									bind:group={selected}
									disabled={!selectable(item)}
								/>
							{/if}
							<div class="min-w-0">
								<div class="flex flex-wrap items-center gap-2">
									<h3 class="text-base font-semibold">{item.studentName}</h3>
									{#if item.readAt === null}
										<StatusBadge label="Unread" tone="warning" />
									{:else}
										<StatusBadge label="Read" tone="neutral" />
									{/if}
									<StatusBadge label={outcomeLabel(item.outcome)} tone={outcomeTone(item.outcome)} />
									<span class="text-xs text-muted-foreground">Attempt {item.attemptNumber}</span>
								</div>
								<p class="mt-1 text-sm text-muted-foreground">
									{item.postingTitle} · {item.companyName}{item.branchName ? ` · ${item.branchName}` : ""}
								</p>
								<p class="mt-1 text-xs text-muted-foreground">
									Applied {formatPhilippineDateTime(item.submittedAt)} · {item.programCode} · Year {item.yearLevel}
								</p>
							</div>
						</div>
						<div class="flex flex-wrap items-center gap-2">
							{#if canStartReview(item)}
								<span class="text-xs text-muted-foreground">Needs review</span>
							{/if}
							<Button href={`/company-representative/applications/${item.applicationId}`} size="sm" variant="outline">
								Open application
								<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
							</Button>
						</div>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>
