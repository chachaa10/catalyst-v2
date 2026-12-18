<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { settle } from "#lib/settle.ts";
	import { overlapsAnyTerm, termIdentityFor, termOverlapMessage, termRangeTooShort, termRangeTooShortMessage } from "@catalyst-v2/core/academics-client";
	import type { TermSemester } from "@catalyst-v2/core/academics-client";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArchiveIcon from "@hugeicons/core-free-icons/ArchiveIcon";
	import BookOpen01Icon from "@hugeicons/core-free-icons/BookOpen01Icon";
	import Flag01Icon from "@hugeicons/core-free-icons/Flag01Icon";
	import HistoryIcon from "@hugeicons/core-free-icons/HistoryIcon";
	import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
	import PencilLineIcon from "@hugeicons/core-free-icons/PencilLineIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import UsersRoundIcon from "@hugeicons/core-free-icons/UsersRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form: { error?: string; fieldErrors?: Record<string, string> } | null;
	}

	let { data, form }: Props = $props();

	let selectedState = $state(untrack(() => data.term.ok ? data.term.value.state : ""));
	let selectedStartDate = $state(untrack(() => data.term.ok ? data.term.value.startsDate : ""));
	let selectedEndDate = $state(untrack(() => data.term.ok ? data.term.value.endsDate : ""));
	let selectedSemester = $state<string>(untrack(() => data.term.ok ? data.term.value.semester : "first"));
	let updateBusy = $state(false);
	let stateBusy = $state(false);

	const semesterOptions: { label: string; value: TermSemester }[] = [
		{ label: "First Semester", value: "first" },
		{ label: "Second Semester", value: "second" },
		{ label: "Mid Year", value: "summer" },
	];

	const stateOptions = [
		{ label: "Planned", value: "planned" },
		{ label: "Active", value: "active" },
		{ label: "Closed", value: "closed" },
	];

	const validSemester = $derived(
		semesterOptions.find((option) => option.value === selectedSemester)?.value
	);

	let generatedIdentity = $derived(validSemester ? termIdentityFor(selectedStartDate, validSemester) : null);

	const rangeTooShort = $derived(selectedStartDate !== "" && selectedEndDate !== "" && termRangeTooShort(selectedStartDate, selectedEndDate));

	const overlapError = $derived(
		data.term.ok
			? overlapsAnyTerm(selectedStartDate, selectedEndDate, data.termRanges, data.term.value.id)
			: false
	);

	const dateErrorId = $derived.by(() => {
		if (rangeTooShort) {
			return "endsAt-range-error";
		}

		if (overlapError) {
			return "endsAt-overlap-error";
		}

		return null;
	});

	const fieldErrors = $derived(form?.fieldErrors);

	$effect(() => {
		const semester = selectedSemester;
		const state = selectedState;
		untrack(() => {
			if (semester !== "" && !validSemester) {
				selectedSemester = "";
			}

			if (state !== "" && !stateOptions.some((option) => option.value === state)) {
				selectedState = "";
			}
		});
	});
</script>

<svelte:head>
	<title>{data.term.ok ? data.term.value.name : "Term"} · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title={data.term.ok ? data.term.value.name : "Term"}
		description={data.term.ok ? `${data.term.value.code} · ${formatDate(data.term.value.startsAt)} to ${formatDate(data.term.value.endsAt)}.` : "Term details did not load."}
	>
		<Button href="/admin/terms" variant="outline" class="min-h-11">All terms</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	{#if data.term.ok}
		{@const term = data.term.value}
		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-label="Term summary">
			<div class="flex flex-wrap items-center gap-3">
				{#if term.archived}
					<StatusBadge label="Archived" tone="neutral" />
				{:else}
					<StatusBadge label={formatStatus(term.state)} />
				{/if}
			</div>
			<ul class="mt-4 grid gap-3 sm:grid-cols-3">
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={Layers01Icon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{formatCount(term.sectionCount, "section")}</span>
				</li>
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={BookOpen01Icon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{formatCount(term.courseCount, "course")}</span>
				</li>
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UsersRoundIcon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{formatCount(term.studentCount, "student")}</span>
				</li>
			</ul>
			<p class="mt-4 flex items-start gap-1.5 text-sm text-muted-foreground">
				<HugeiconsIcon icon={HistoryIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				<span>
					Created {formatDateTime(term.createdAt)}. Updated {formatDateTime(term.updatedAt)}.
				</span>
			</p>
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="edit-term-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={PencilLineIcon} class="size-4.5" />
				</span>
				<h2 id="edit-term-title" class="text-base font-semibold">Edit term</h2>
			</div>
			<form
				novalidate
				method="POST"
				action="?/update"
				use:enhance={() => {
					updateBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update());
						updateBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
				class="mt-5 grid gap-4 sm:grid-cols-2"
			>
				<Field>
					<FieldLabel for="startsAt">Start date</FieldLabel>
					<Input id="startsAt" name="startsAt" type="date" required bind:value={selectedStartDate} class="tabular-nums" />
					{#if fieldErrors?.["startsAt"]}
						<FieldError>{fieldErrors["startsAt"]}</FieldError>
					{/if}
				</Field>

				<Field>
					<FieldLabel for="endsAt">End date</FieldLabel>
					<Input id="endsAt" name="endsAt" type="date" required bind:value={selectedEndDate} class="tabular-nums" aria-describedby={dateErrorId} />
					{#if rangeTooShort}
						<FieldError id="endsAt-range-error">{termRangeTooShortMessage}</FieldError>
					{:else if overlapError}
						<FieldError id="endsAt-overlap-error">{termOverlapMessage}</FieldError>
					{:else if fieldErrors?.["endsAt"]}
						<FieldError>{fieldErrors["endsAt"]}</FieldError>
					{/if}
				</Field>

				<Field>
					<FieldLabel for="semester">Semester</FieldLabel>
					<Select.Root type="single" name="semester" bind:value={selectedSemester} items={semesterOptions}>
						<Select.Trigger id="semester" aria-label="Semester">
							<Select.Value placeholder="Choose a semester" />
						</Select.Trigger>
						<Select.Content>
							{#each semesterOptions as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
					{#if fieldErrors?.["semester"]}
						<FieldError>{fieldErrors["semester"]}</FieldError>
					{/if}
				</Field>

				<Field class="sm:col-span-2">
					<span class="text-sm font-medium">Generated term name</span>
					{#if generatedIdentity}
						<p class="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
							<span class="font-medium">{generatedIdentity.name}</span>
							<span class="text-muted-foreground tabular-nums">· {generatedIdentity.code}</span>
						</p>
					{:else}
						<p class="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
							{validSemester ? "Enter a valid start date to preview the term name." : "Choose a semester to preview the term name."}
						</p>
					{/if}
				</Field>

				<div class="border-t border-border pt-4 sm:col-span-2">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={updateBusy || rangeTooShort} aria-busy={updateBusy} aria-describedby={dateErrorId}>
						<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
						{updateBusy ? "Saving term…" : "Save term"}
					</Button>
				</div>
			</form>
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="state-term-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={Flag01Icon} class="size-4.5" />
				</span>
				<h2 id="state-term-title" class="text-base font-semibold">State</h2>
			</div>
			<form
				novalidate
				method="POST"
				action="?/state"
				use:enhance={() => {
					stateBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update());
						stateBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
				class="mt-5 flex flex-col gap-4"
			>
				<Field>
					<FieldLabel for="state">State</FieldLabel>
					<Select.Root type="single" name="state" bind:value={selectedState} items={stateOptions}>
						<Select.Trigger id="state" aria-label="State">
							<Select.Value placeholder="Choose a state" />
						</Select.Trigger>
						<Select.Content>
							{#each stateOptions as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
					{#if fieldErrors?.["state"]}
						<FieldError>{fieldErrors["state"]}</FieldError>
					{/if}
				</Field>

				<Field>
					<FieldLabel for="note">Note (optional)</FieldLabel>
					<Textarea id="note" name="note" rows={2} placeholder="Optional note for the audit log" />
				</Field>

				<div class="border-t border-border pt-4">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={stateBusy} aria-busy={stateBusy}>
						<HugeiconsIcon icon={Flag01Icon} data-icon="inline-start" aria-hidden="true" />
						{stateBusy ? "Setting state…" : "Set state"}
					</Button>
				</div>
			</form>
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-labelledby="archive-term-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-warning-soft text-state-warning-ink" aria-hidden="true">
					<HugeiconsIcon icon={ArchiveIcon} class="size-4.5" />
				</span>
				<h2 id="archive-term-title" class="text-base font-semibold">Archive</h2>
			</div>
			<p class="mt-2 text-sm text-muted-foreground">
				Archiving hides the term from active lists. You can restore it later.
			</p>
			<div class="mt-4">
				{#if term.archived}
					<ConfirmAction
						action="?/restore"
						label="Restore term"
						title="Restore this term?"
						description="The term returns to active lists."
						submitLabel="Restore term"
						reasonLabel="Reason"
					/>
				{:else}
					<ConfirmAction
						action="?/archive"
						label="Archive term"
						title="Archive this term?"
						description="The term leaves active lists. You can restore it later."
						submitLabel="Archive term"
						reasonLabel="Reason"
						reasonRequired={true}
						variant="destructive"
					/>
				{/if}
			</div>
		</section>
	{:else}
		<FeedbackState kind="error" title="Term did not load" description={data.term.message} href="/admin/terms" actionLabel="All terms" />
	{/if}
</div>
