<script lang="ts">
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { Button } from "#lib/components/ui/button/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterInput from "#lib/admin/components/filter-input.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import FolderArchiveIcon from "@hugeicons/core-free-icons/FolderArchiveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let selectedType = $derived(data.type);

	type ArchiveRow = (typeof data.page.rows)[number];

	const columns = [
		{ id: "title", label: "Title", value: (row: ArchiveRow) => row.title },
		{ id: "type", label: "Type", value: (row: ArchiveRow) => formatStatus(row.type) },
		{ id: "detail", label: "Detail", value: (row: ArchiveRow) => row.subtitle },
		{
			id: "archived",
			label: "Archived",
			value: (row: ArchiveRow) => formatDateTime(row.archivedAt),
		},
	] as const;

	const typeOptions = [
		{ label: "All types", value: "all" },
		{ label: "Term", value: "term" },
		{ label: "Section", value: "section" },
		{ label: "Section course", value: "section_course" },
		{ label: "Placement", value: "placement" },
		{ label: "Audit", value: "audit" },
	];

	const hrefFor = (target: number) => {
		const params = new URLSearchParams();

		params.set("type", data.type);

		if (data.from) {
			params.set("from", data.from);
		}

		if (data.to) {
			params.set("to", data.to);
		}

		params.set("size", String(data.page.size));
		params.set("page", String(target));

		return `/admin/archive?${params.toString()}`;
	};

	const recordHref = (id: string, recordType: string) => {
		const params = new URLSearchParams();

		params.set("type", data.type);

		if (data.from) {
			params.set("from", data.from);
		}

		if (data.to) {
			params.set("to", data.to);
		}

		params.set("id", id);

		params.set("recordType", recordType);

		return `/admin/archive?${params.toString()}`;
	};
</script>

<svelte:head>
	<title>Archive · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Archive"
		description="Archived terms, sections, placements, and audit records. Open a record to read its stored fields."
	/>

	<FilterBar hasActiveFilters={data.type !== "all" || Boolean(data.from) || Boolean(data.to)}>
		<FilterSelect
			name="type"
			label="Type"
			icon={FolderArchiveIcon}
			options={typeOptions}
			bind:value={selectedType}
			triggerId="type"
			defaultValue="all"
		/>
		<FilterInput name="from" label="From" icon={Calendar01Icon} type="date" value={data.from} />
		<FilterInput name="to" label="To" icon={Calendar01Icon} type="date" value={data.to} />
	</FilterBar>

	{#if data.recordId}
		{#if data.record.ok}
			<section
				class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6"
				aria-label="Archived record"
			>
				<div class="flex flex-wrap items-center gap-2">
					<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary" aria-hidden="true">
						<HugeiconsIcon icon={FolderArchiveIcon} class="size-4" />
					</span>
					<h2 class="text-base font-semibold">{data.record.value.title}</h2>
					<StatusBadge label={formatStatus(data.record.value.type)} />
				</div>
				<p class="text-sm text-muted-foreground tabular-nums">
					Archived {data.record.value.archivedAt
						? formatDateTime(data.record.value.archivedAt)
						: "at an unknown time"}
				</p>
				<dl class="grid gap-3 sm:grid-cols-2">
					{#each data.record.value.fields as field (field.label)}
						<div class="rounded-lg bg-muted/40 px-3 py-2.5">
							<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
								{field.label}
							</dt>
							<dd class="mt-1 text-sm tabular-nums">{field.value || "Not set"}</dd>
						</div>
					{/each}
				</dl>
				{#if data.record.value.children.length > 0}
					<div class="flex flex-wrap gap-2">
						{#each data.record.value.children as child (child.label)}
							<span
								class="inline-flex items-center rounded-full border border-state-neutral-ink/30 bg-state-neutral-soft px-2 py-1 text-xs font-medium text-state-neutral-ink tabular-nums"
							>
								{child.label}: {child.value}
							</span>
						{/each}
					</div>
				{/if}
			</section>
		{:else if data.record.message}
			<FeedbackState
				kind="error"
				title="Archived record did not load"
				description={data.record.message}
			/>
		{/if}
	{/if}

	{#if data.records.ok}
		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No archived records match"
				description="Try a different type or date range."
			/>
		{:else}
			{#snippet cell(row: ArchiveRow, columnId: string)}
				{#if columnId === "title"}
					<a
						class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						href={resolve(toAppPath(recordHref(row.id, row.type)))}
					>
						{row.title}
					</a>
				{:else if columnId === "type"}
					<StatusBadge label={formatStatus(row.type)} />
				{:else if columnId === "detail"}
					{row.subtitle}
				{:else if columnId === "archived"}
					{formatDateTime(row.archivedAt)}
				{/if}
			{/snippet}

			<FlexibleTable
				rows={data.page.rows}
				{columns}
				rowKey={(row: ArchiveRow) => `${row.type}:${row.id}`}
				{cell}
				label="Archived records"
				resultLabel={matchCount(data.page.total, "archived record")}
				manual
				statusColumn="type"
			/>
		{/if}

		{#if data.page.pageCount > 1}
			<div class="flex flex-wrap items-center gap-3">
				{#if data.page.page > 1}
					<Button variant="outline" href={hrefFor(data.page.page - 1)}>Previous</Button>
				{/if}
				<span class="text-sm text-muted-foreground tabular-nums">
					Page {data.page.page} of {data.page.pageCount}
				</span>
				{#if data.page.page < data.page.pageCount}
					<Button variant="outline" href={hrefFor(data.page.page + 1)}>Next</Button>
				{/if}
			</div>
		{/if}
	{:else}
		<FeedbackState
			kind="error"
			title="Archive did not load"
			description={data.records.message}
			href="/admin/archive"
			actionLabel="Retry"
		/>
	{/if}
</div>
