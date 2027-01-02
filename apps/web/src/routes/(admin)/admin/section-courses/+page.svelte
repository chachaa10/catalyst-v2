<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { FieldError } from "#lib/components/ui/field/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import RefreshCwIcon from "@hugeicons/core-free-icons/RefreshCwIcon";
	import UserCogIcon from "@hugeicons/core-free-icons/UserCogIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FilterBar from "#lib/components/shared/filter-bar.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import Pager from "#lib/components/shared/pager.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import { settle } from "#lib/settle.ts";
	import {
		initialBulkReassignValues,
		sectionCourseBulkErrors,
		sectionCourseBulkSubmitLabel,
		sectionCourseListCell,
		sectionCourseListColumns,
		sectionCourseListResultLabel,
	} from "#lib/features/admin/section-courses-presentation.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form: { error?: string; fieldErrors?: Record<string, string> } | null;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	let selectedAdviser = $state(
		untrack(() => initialBulkReassignValues(loaded.adviserOptions).adviserId)
	);

	let busy = $state(false);

	const bulkErrors = $derived(sectionCourseBulkErrors(form));

	type SectionCourseRow = (typeof loaded.page.rows)[number];
</script>

<svelte:head>
	<title>Section courses · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader title="Section courses" description="One adviser per program and term for all current and future sections.">
		<Button href="/admin/section-courses/new" class="min-h-11">
			<HugeiconsIcon icon={Add01Icon} data-icon="inline-start" aria-hidden="true" />
			New section course
		</Button>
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

	<FilterBar
		search={data.search}
		searchLabel="Search section courses (optional)"
		searchPlaceholder="Search section courses…"
	/>

	{#if loaded.sectionCourses.ok}
		{#if loaded.page.rows.length === 0}
			<FeedbackState kind="empty" title="No section courses match" description="Try a different search, or create a new section course." />
		{:else}
			<form
				novalidate
				method="POST"
				action="?/bulkReassign"
				use:enhance={() => {
					busy = true;

					return async ({ update }) => {
						const outcome = await settle(() => update());
						busy = false;

						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
				class="flex flex-col gap-4"
			>
				{#if bulkErrors.ids}
					<FieldError>{bulkErrors.ids}</FieldError>
				{/if}

				<DataTable
					rows={loaded.page.rows}
					columns={sectionCourseListColumns}
					rowKey={(course: SectionCourseRow) => course.id}
					{cell}
					label="Section courses"
					resultLabel={sectionCourseListResultLabel(loaded.page.total)}
					manual
					statusColumn="status"
					selectionName="sectionCourseId"
					selectable={() => true}
				/>

				{#snippet cell(course: SectionCourseRow, columnId: string)}
					{@const display = sectionCourseListCell(course, columnId)}
					{#if display.kind === "link"}
						<a
							class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
							href={resolve(toAppPath(display.href))}
						>
							{display.text}
						</a>
					{:else if display.kind === "badge"}
						<StatusBadge label={display.label} tone={display.tone} />
					{:else if display.kind === "numeric"}
						<span class="tabular-nums">{display.text}</span>
					{:else if display.kind === "text"}
						{display.text}
					{/if}
				{/snippet}

				<section class="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="bulk-reassign-title">
					<div class="flex items-center gap-3">
						<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink" aria-hidden="true">
							<HugeiconsIcon icon={UserCogIcon} class="size-4.5" />
						</span>
						<div class="min-w-0">
							<h2 id="bulk-reassign-title" class="text-base font-semibold">Reassign selected</h2>
							<p class="text-sm text-muted-foreground">Choose a new adviser and give a handoff reason for the selected assignments.</p>
						</div>
					</div>
					<div class="mt-5 flex flex-col gap-4">
						<div class="grid gap-4 lg:grid-cols-2">
							<FormField error={bulkErrors.adviserId} id="adviserId" label="Adviser">
								{#snippet children({ ariaInvalid, describedBy, id })}
									<Select.Root type="single" name="adviserId" bind:value={selectedAdviser} items={loaded.adviserOptions}>
										<Select.Trigger
											{id}
											aria-label="Adviser"
											aria-invalid={ariaInvalid}
											aria-describedby={describedBy}
										>
											<Select.Value />
										</Select.Trigger>
										<Select.Content>
											{#each loaded.adviserOptions as option (option.value)}
												<Select.Item value={option.value}>{option.label}</Select.Item>
											{/each}
										</Select.Content>
									</Select.Root>
								{/snippet}
							</FormField>

							<FormField error={bulkErrors.reason} id="reason" label="Reason" optional>
								{#snippet children({ ariaInvalid, describedBy, id })}
									<Textarea
										{id}
										name="reason"
										rows={2}
										placeholder="Reason for the handoff"
										aria-invalid={ariaInvalid}
										aria-describedby={describedBy}
									/>
								{/snippet}
							</FormField>
						</div>

						<div class="border-t border-border pt-4">
							<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
								<HugeiconsIcon icon={RefreshCwIcon} data-icon="inline-start" aria-hidden="true" />
								{sectionCourseBulkSubmitLabel(busy)}
							</Button>
						</div>
					</div>
				</section>
			</form>
		{/if}

		<Pager basePath="/admin/section-courses" search={data.search} page={loaded.page.page} pageCount={loaded.page.pageCount} size={loaded.page.size} />
	{:else}
		<FeedbackState kind="error" title="Section courses did not load" description={loaded.sectionCourses.message} href="/admin/section-courses" actionLabel="Retry" />
	{/if}
</div>
