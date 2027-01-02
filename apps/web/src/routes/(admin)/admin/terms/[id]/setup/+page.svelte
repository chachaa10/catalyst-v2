<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { settle } from "#lib/settle.ts";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import HistoryIcon from "@hugeicons/core-free-icons/HistoryIcon";
	import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import {
		cohortHoursSummary,
		termCopySubmitLabel,
		termLockSubmitLabel,
		termOverrideSubmitLabel,
		termTransitionSubmitLabel,
	} from "#lib/features/admin/terms-presentation.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form: {
			error?: string;
			fieldErrors?: Record<string, string>;
			copyPreview?: {
				excluded: {
					adviserAssignments: number;
					enrollments: number;
					placements: number;
					students: number;
				};
				sections: readonly unknown[];
				settings: readonly unknown[];
				targetTermCode: string;
			};
		} | null;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const loadedTerm = $derived(loaded.term.ok ? loaded.term.value : null);

	const heading = $derived(
		loadedTerm === null
			? "Cohort lock and copy"
			: `Cohort lock and copy · ${loadedTerm.name}`
	);

	let scheduleBusy = $state(false);
	let lockBusy = $state(false);
	let overrideBusy = $state(false);
	let hoursBusy = $state(false);
	let previewBusy = $state(false);
	let copyBusy = $state(false);
	let copyTargetTermId = $state("");

	const programOptions = $derived(
		loaded.cohortSettings.map((row) => ({
			label: row.programCode,
			value: row.programId,
		}))
	);

	untrack(() => {
		copyTargetTermId = loaded.upcomingTerms[0]?.value ?? "";
	});
</script>

<svelte:head>
	<title>{heading}</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title={heading} description="Lock cohort hours before term start, schedule transitions and copy term setup.">
		{#if loadedTerm}
			<Button href={`/admin/terms/${loadedTerm.id}`} variant="outline" class="min-h-11">Back to term</Button>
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
		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="cohort-settings-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={Layers01Icon} class="size-4.5" />
				</span>
				<h2 id="cohort-settings-title" class="text-base font-semibold">Cohort hours and lock</h2>
			</div>
			<p class="mt-2 text-sm text-muted-foreground">
				All three limits freeze together before the term starts. Locked values stay unchanged through overrides, copies, reassignment and later enrollment.
			</p>
			{#if loaded.cohortSettings.length > 0}
				<ul class="mt-4 grid gap-2 sm:grid-cols-2">
					{#each loaded.cohortSettings as setting (setting.id)}
						<li class="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
							<div class="flex items-center justify-between gap-2">
								<span class="font-medium">{setting.programCode}</span>
								<StatusBadge label={setting.lockLabel} tone={setting.locked ? "success" : "warning"} />
							</div>
							<p class="mt-1 text-muted-foreground tabular-nums">{cohortHoursSummary(setting)}</p>
							{#if setting.overrideJustification}
								<p class="mt-1 text-xs text-muted-foreground">Override justification: {setting.overrideJustification}</p>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			<form
				novalidate
				method="POST"
				action="?/setRequiredHours"
				use:enhance={() => {
					hoursBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update());
						hoursBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
				class="mt-5 grid gap-4 sm:grid-cols-2"
			>
				<FormField id="cohortProgram" label="Program">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root type="single" name="programId" items={programOptions}>
							<Select.Trigger
								{id}
								aria-label="Program"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="Choose a program" />
							</Select.Trigger>
							<Select.Content>
								{#each programOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>
				<FormField
					error={form?.fieldErrors?.['requiredHours']}
					id="requiredHours"
					label="Required hours"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="requiredHours"
							type="number"
							min="1"
							step="1"
							required
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<div class="sm:col-span-2">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={hoursBusy} aria-busy={hoursBusy}>
						{hoursBusy ? "Saving required hours…" : "Save required hours"}
					</Button>
				</div>
			</form>
			<form
				method="POST"
				action="?/lock"
				use:enhance={() => {
					lockBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update());
						lockBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
				class="mt-4 border-t border-border pt-4"
			>
				<Button type="submit" variant="outline" class="min-h-11 w-full sm:w-auto" disabled={lockBusy} aria-busy={lockBusy}>
					{termLockSubmitLabel(lockBusy)}
				</Button>
			</form>
		</section>

		<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="schedule-term-title">
			<div class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={HistoryIcon} class="size-4.5" />
				</span>
				<h2 id="schedule-term-title" class="text-base font-semibold">Scheduled transitions</h2>
			</div>
			<form
				novalidate
				method="POST"
				action="?/schedule"
				use:enhance={() => {
					scheduleBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update());
						scheduleBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
				class="mt-5 grid gap-4 sm:grid-cols-2"
			>
				<FormField
					error={form?.fieldErrors?.['autoActivateAt']}
					id="autoActivateAt"
					label="Automatic activation"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="autoActivateAt"
							type="datetime-local"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField
					error={form?.fieldErrors?.['autoCloseAt']}
					id="autoCloseAt"
					label="Automatic closure"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="autoCloseAt"
							type="datetime-local"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<div class="sm:col-span-2">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={scheduleBusy} aria-busy={scheduleBusy}>
						{termTransitionSubmitLabel(scheduleBusy)}
					</Button>
				</div>
			</form>
			<form
				novalidate
				method="POST"
				action="?/override"
				use:enhance={() => {
					overrideBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update());
						overrideBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
				class="mt-5 grid gap-4 border-t border-border pt-4 sm:grid-cols-2"
			>
				<FormField id="overrideState" label="Manual override state">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root type="single" name="state" items={[{ label: "Active", value: "active" }, { label: "Closed", value: "closed" }]}>
							<Select.Trigger
								{id}
								aria-label="Manual override state"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="Choose a state" />
							</Select.Trigger>
							<Select.Content>
								<Select.Item value="active">Active</Select.Item>
								<Select.Item value="closed">Closed</Select.Item>
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>
				<FormField id="overrideNote" label="Note" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="note"
							type="text"
							placeholder="Reason for the manual override"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<div class="sm:col-span-2">
					<Button type="submit" variant="outline" class="min-h-11 w-full sm:w-auto" disabled={overrideBusy} aria-busy={overrideBusy}>
						{termOverrideSubmitLabel(overrideBusy)}
					</Button>
				</div>
			</form>
		</section>

		{#if loaded.upcomingTerms.length > 0}
			<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="copy-term-title">
				<div class="flex items-center gap-3">
					<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={Layers01Icon} class="size-4.5" />
					</span>
					<h2 id="copy-term-title" class="text-base font-semibold">Copy to an upcoming term</h2>
				</div>
				<p class="mt-2 text-sm text-muted-foreground">
					Copies settings and section structures only. People, enrollments, assignments and internship history stay out of the copy.
				</p>
				<div class="mt-5 grid gap-4 sm:grid-cols-[1fr_auto]">
					<FormField id="copyTarget" label="Target upcoming term">
						{#snippet children({ ariaInvalid, describedBy, id })}
							<Select.Root type="single" name="targetTermId" bind:value={copyTargetTermId} items={loaded.upcomingTerms}>
								<Select.Trigger
									{id}
									aria-label="Target upcoming term"
									aria-invalid={ariaInvalid}
									aria-describedby={describedBy}
								>
									<Select.Value placeholder="Choose an upcoming term" />
								</Select.Trigger>
								<Select.Content>
									{#each loaded.upcomingTerms as option (option.value)}
										<Select.Item value={option.value}>{option.label}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						{/snippet}
					</FormField>
					<div class="flex flex-wrap items-end gap-2">
						<form
							method="POST"
							action="?/copyPreview"
							use:enhance={() => {
								previewBusy = true;
								return async ({ update }) => {
									const outcome = await settle(() => update());
									previewBusy = false;
									if (!outcome.ok) {
										throw outcome.error;
									}
								};
							}}
						>
							<input type="hidden" name="targetTermId" value={copyTargetTermId} />
							<Button type="submit" variant="outline" class="min-h-11" disabled={previewBusy || copyTargetTermId === ""} aria-busy={previewBusy}>
								{previewBusy ? "Preparing preview…" : "Preview copy"}
							</Button>
						</form>
						<form
							method="POST"
							action="?/copy"
							use:enhance={() => {
								copyBusy = true;
								return async ({ update }) => {
									const outcome = await settle(() => update());
									copyBusy = false;
									if (!outcome.ok) {
										throw outcome.error;
									}
								};
							}}
						>
							<input type="hidden" name="targetTermId" value={copyTargetTermId} />
							<Button type="submit" class="min-h-11" disabled={copyBusy || copyTargetTermId === ""} aria-busy={copyBusy}>
								{termCopySubmitLabel(copyBusy)}
							</Button>
						</form>
					</div>
				</div>
				{#if form?.copyPreview}
					{@const preview = form.copyPreview}
					<div class="mt-4 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm" role="status">
						<p class="font-medium">Copy preview into {preview.targetTermCode}</p>
						<ul class="mt-2 grid gap-1 text-muted-foreground">
							<li>Cohort settings: {preview.settings.length}</li>
							<li>Section structures: {preview.sections.length}</li>
							<li>Excluded people: {preview.excluded.students}, enrollments: {preview.excluded.enrollments}, assignments: {preview.excluded.adviserAssignments}, placements: {preview.excluded.placements}</li>
						</ul>
					</div>
				{/if}
			</section>
		{/if}
	{:else}
		<FeedbackState kind="error" title="Term did not load" description={loaded.term.message} href="/admin/terms" actionLabel="All terms" />
	{/if}
</div>
