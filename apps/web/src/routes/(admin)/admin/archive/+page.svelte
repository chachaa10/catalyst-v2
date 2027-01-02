<script lang="ts">
	import { enhance } from "$app/forms";
	import { Input } from "#lib/components/ui/input/index.js";
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { Button } from "#lib/components/ui/button/index.js";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FilterBar from "#lib/components/shared/filter-bar.svelte";
	import FilterInput from "#lib/components/shared/filter-input.svelte";
	import FilterSelect from "#lib/components/shared/filter-select.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import {
		archiveFilterValues,
		archiveListView,
		archiveRowKey,
		syncArchiveFilterValues,
	} from "#lib/features/admin/archive-presentation.ts";
	import type { ArchiveRow } from "#lib/features/admin/archive-presentation.ts";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import FolderArchiveIcon from "@hugeicons/core-free-icons/FolderArchiveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";
	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	let busy = $state(false);

	const loaded = $derived(await data.deferred);
	const view = $derived(archiveListView({ ...data, ...loaded }));

	let selectedFilters = $state(untrack(() => archiveFilterValues(data)));

	$effect(() => {
		const next = archiveFilterValues(data);
		untrack(() => {
			selectedFilters = syncArchiveFilterValues(selectedFilters, next);
		});
	});
</script>

<svelte:head>
	<title>Archive · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Archive"
		description="Find archived accounts, academic records and announcements."
	/>

	<FilterBar hasActiveFilters={view.hasActiveFilters}>
		<FilterInput name="search" label="Search" icon={FolderArchiveIcon} value={data.search} />
		<FilterSelect
			name="type"
			label="Type"
			icon={FolderArchiveIcon}
			options={view.typeOptions}
			bind:value={selectedFilters.type}
			triggerId="type"
			defaultValue="all"
		/>
		<FilterInput name="from" label="From" icon={Calendar01Icon} type="date" value={data.from} />
		<FilterInput name="to" label="To" icon={Calendar01Icon} type="date" value={data.to} />
	</FilterBar>

	{#if form?.problem}<p role="alert">{form.problem}</p>{/if}
	{#if form?.restored}<p role="status">Restored {form.restored} from the Archive.</p>
	{:else if view.recordView}
		<section
			class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6"
			aria-label="Archived record"
		>
			<div class="flex flex-wrap items-center gap-2">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary" aria-hidden="true">
					<HugeiconsIcon icon={FolderArchiveIcon} class="size-4" />
				</span>
				<h2 class="text-base font-semibold">{view.recordView.title}</h2>
				<StatusBadge label={view.recordView.typeLabel} />
			</div>
			<p class="text-sm text-muted-foreground tabular-nums">
				{view.recordView.archivedLabel}
			</p>
			<dl class="grid gap-3 sm:grid-cols-2">
				{#each view.recordView.fields as field (field.label)}
					<div class="rounded-lg bg-muted/40 px-3 py-2.5">
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							{field.label}
						</dt>
						<dd class="mt-1 text-sm tabular-nums">{field.value}</dd>
					</div>
				{/each}
			</dl>
			{#if view.recordView.children.length > 0}
				<div class="flex flex-wrap gap-2">
					{#each view.recordView.children as child (child.label)}
						<span
							class="inline-flex items-center rounded-full border border-state-neutral-ink/30 bg-state-neutral-soft px-2 py-1 text-xs font-medium text-state-neutral-ink tabular-nums"
						>
							{child.label}: {child.value}
						</span>
					{/each}
				</div>
			{/if}
			{#if loaded.record.ok && loaded.record.value}
				{@const record = loaded.record.value}
				<form method="POST" action="?/restore" use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update();
						busy = false;
					};
				}}>
					<Input type="hidden" name="id" value={record.id} />
					<Input type="hidden" name="type" value={record.type} />
					<Input type="hidden" name="archivedAt" value={record.archivedAt ?? ""} />
					<Button type="submit" aria-busy={busy} disabled={busy}>
						{busy ? "Restoring…" : "Restore record"}
					</Button>
				</form>
			{/if}
		</section>
	{:else if view.recordErrorMessage}
		<FeedbackState
			kind="error"
			title="Archived record did not load"
			description={view.recordErrorMessage}
		/>
	{/if}

	{#if view.recordsOk}
		{#if view.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No archived records match"
				description="Try a different type or date range."
			/>
		{:else}
			{#snippet cell(row: ArchiveRow, columnId: string)}
				{@const entry = view.cell(row, columnId)}
				{#if entry.kind === "link"}
					<a
						class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						href={resolve(toAppPath(entry.href))}
					>
						{entry.text}
					</a>
				{:else if entry.kind === "status"}
					<StatusBadge label={entry.label} />
				{:else if entry.kind === "text"}
					{entry.text}
				{/if}
			{/snippet}

			<DataTable
				rows={view.rows}
				columns={view.columns}
				rowKey={archiveRowKey}
				{cell}
				label="Archived records"
				resultLabel={view.resultLabel}
				manual
				statusColumn="type"
			/>
		{/if}

		{#if view.pageCount > 1}
			<div class="flex flex-wrap items-center gap-3">
				{#if view.previousHref}
					<Button variant="outline" href={view.previousHref}>Previous</Button>
				{/if}
				<span class="text-sm text-muted-foreground tabular-nums">
					Page {view.page} of {view.pageCount}
				</span>
				{#if view.nextHref}
					<Button variant="outline" href={view.nextHref}>Next</Button>
				{/if}
			</div>
		{/if}
	{:else}
		<FeedbackState
			kind="error"
			title="Archive did not load"
			description={view.recordsErrorMessage}
			href="/admin/archive"
			actionLabel="Retry"
		/>
	{/if}
</div>
