<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { settle } from "#lib/settle.ts";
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

	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FormField from "#lib/components/shared/form-field.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import {
		initialTermDetailValues,
		sanitizeTermFormValues,
		termArchiveConfirmation,
		termDetailHeading,
		termDetailSummary,
		termEditStateOptions,
		termFormModel,
		termSemesterOptions,
		termStateSubmitLabel,
		termUpdateSubmitLabel,
	} from "#lib/features/admin/terms-presentation.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form: { error?: string; fieldErrors?: Record<string, string> } | null;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const loadedTerm = $derived(loaded.term.ok ? loaded.term.value : null);
	const heading = $derived(termDetailHeading(loadedTerm));

	let formValues = $state(
		untrack(() => initialTermDetailValues(loadedTerm))
	);

	let updateBusy = $state(false);
	let stateBusy = $state(false);

	const model = $derived(
		termFormModel({
			excludeTermId: loadedTerm?.id,
			fieldErrors: form?.fieldErrors,
			mode: "edit",
			termRanges: loaded.termRanges,
			values: formValues,
		})
	);

	$effect(() => {
		const sanitized = sanitizeTermFormValues(
			formValues,
			termEditStateOptions
		);

		untrack(() => {
			if (sanitized.semester !== formValues.semester) {
				formValues.semester = sanitized.semester;
			}

			if (sanitized.state !== formValues.state) {
				formValues.state = sanitized.state;
			}
		});
	});
</script>

<svelte:head>
	<title>{heading.pageTitle}</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title={heading.title}
		description={heading.description}
	>
		<Button href="/admin/terms" variant="outline" class="min-h-11">All terms</Button>
		{#if loadedTerm}
			{#if !loadedTerm.archived}
				<Button variant="outline" href={`/admin/terms/${loadedTerm.id}/enrollments`}>Enrollments</Button>
				<Button variant="outline" href={`/admin/terms/${loadedTerm.id}/assignments`}>Adviser assignments</Button>
			{/if}
			<Button href={`/admin/terms/${loadedTerm.id}/setup`} class="min-h-11">Cohort lock and copy</Button>
		{/if}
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

	{#if loaded.term.ok}
		{@const term = loaded.term.value}
		{@const summary = termDetailSummary(term)}
		{@const confirmation = termArchiveConfirmation(term.archived)}
		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6" aria-label="Term summary">
			<div class="flex flex-wrap items-center gap-3">
				<StatusBadge label={summary.status.label} tone={summary.status.tone} />
			</div>
			<ul class="mt-4 grid gap-3 sm:grid-cols-3">
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={Layers01Icon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{summary.sectionCountLabel}</span>
				</li>
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={BookOpen01Icon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{summary.courseCountLabel}</span>
				</li>
				<li class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
					<span class="grid size-8 shrink-0 place-items-center rounded-md bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UsersRoundIcon} class="size-4" />
					</span>
					<span class="truncate text-sm font-medium tabular-nums">{summary.studentCountLabel}</span>
				</li>
			</ul>
			<p class="mt-4 flex items-start gap-1.5 text-sm text-muted-foreground">
				<HugeiconsIcon icon={HistoryIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				<span>
					{summary.createdUpdatedLabel}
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
				<FormField error={model.startsAtError} id="startsAt" label="Start date">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="startsAt"
							type="date"
							required
							bind:value={formValues.startsAt}
							class="tabular-nums"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>

				<Field>
					<FieldLabel for="endsAt">End date</FieldLabel>
					<Input id="endsAt" name="endsAt" type="date" required bind:value={formValues.endsAt} class="tabular-nums" aria-describedby={model.dateErrorId} />
					{#if model.endsAtError}
						<FieldError id={model.endsAtError.id}>{model.endsAtError.message}</FieldError>
					{/if}
				</Field>

				<FormField error={model.semesterError} id="semester" label="Semester">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root type="single" name="semester" bind:value={formValues.semester} items={termSemesterOptions}>
							<Select.Trigger
								{id}
								aria-label="Semester"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="Choose a semester" />
							</Select.Trigger>
							<Select.Content>
								{#each termSemesterOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>

				<Field class="sm:col-span-2">
					<span class="text-sm font-medium">Generated term name</span>
					{#if model.identity}
						<p class="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
							<span class="font-medium">{model.identity.name}</span>
							<span class="text-muted-foreground tabular-nums">· {model.identity.code}</span>
						</p>
					{:else}
						<p class="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
							{model.identityPlaceholder}
						</p>
					{/if}
				</Field>

				<div class="border-t border-border pt-4 sm:col-span-2">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={updateBusy || model.submitDisabled} aria-busy={updateBusy} aria-describedby={model.dateErrorId}>
						<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
						{termUpdateSubmitLabel(updateBusy)}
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
				<FormField error={model.stateError} id="state" label="State">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root type="single" name="state" bind:value={formValues.state} items={termEditStateOptions}>
							<Select.Trigger
								{id}
								aria-label="State"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="Choose a state" />
							</Select.Trigger>
							<Select.Content>
								{#each termEditStateOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>

				<FormField id="note" label="Note" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Textarea
							{id}
							name="note"
							rows={2}
							placeholder="Optional note for the audit log"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>

				<div class="border-t border-border pt-4">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={stateBusy} aria-busy={stateBusy}>
						<HugeiconsIcon icon={Flag01Icon} data-icon="inline-start" aria-hidden="true" />
						{termStateSubmitLabel(stateBusy)}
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
				<ConfirmDialog {...confirmation} />
			</div>
		</section>
	{:else}
		<FeedbackState kind="error" title="Term did not load" description={loaded.term.message} href="/admin/terms" actionLabel="All terms" />
	{/if}
</div>
