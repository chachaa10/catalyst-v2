<script lang="ts">
	import { resolve } from "$app/paths";
	import { Button } from "#lib/components/ui/button/index.js";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import ToggleOnIcon from "@hugeicons/core-free-icons/ToggleOnIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatCount, formatDate, formatStatus, matchCount } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data }: Props = $props();

	let selectedState = $derived(data.state);

	type TermRow = (typeof data.page.rows)[number];

	const columns = [
		{ id: "name", label: "Name", value: (term: TermRow) => term.name },
		{ id: "code", label: "Code", value: (term: TermRow) => term.code },
		{ id: "state", label: "State", value: (term: TermRow) => (term.archived ? "Archived" : formatStatus(term.state)) },
		{ id: "starts", label: "Starts", value: (term: TermRow) => formatDate(term.startsAt) },
		{ id: "ends", label: "Ends", value: (term: TermRow) => formatDate(term.endsAt) },
		{ id: "sections", label: "Sections", align: "right", value: (term: TermRow) => term.sectionCount },
		{ id: "courses", label: "Courses", align: "right", value: (term: TermRow) => term.courseCount },
		{ id: "students", label: "Students", align: "right", value: (term: TermRow) => term.studentCount },
	] as const;

	const archiveOptions = [
		{ label: "Not archived", value: "" },
		{ label: "Archived", value: "archived" },
		{ label: "All", value: "all" },
	];

	const stateOptions = [
		{ label: "All states", value: "" },
		{ label: "Planned", value: "planned" },
		{ label: "Active", value: "active" },
		{ label: "Closed", value: "closed" },
	];
</script>

<svelte:head>
	<title>Terms · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader title="Terms" description="School terms. Open a term to edit its dates and state.">
		<Button href="/admin/terms/new" class="min-h-11">
			<HugeiconsIcon icon={Add01Icon} data-icon="inline-start" aria-hidden="true" />
			New term
		</Button>
	</PageHeader>

	<FilterBar
		search={data.search}
		searchLabel="Search terms (optional)"
		searchPlaceholder="Search terms…"
		status={data.archive}
		statuses={archiveOptions}
		hasActiveFilters={Boolean(data.state)}
	>
		<FilterSelect
			name="state"
			label="Term state"
			icon={ToggleOnIcon}
			options={stateOptions}
			bind:value={selectedState}
		/>
	</FilterBar>

	{#if data.terms.ok}
		{#if data.page.rows.length === 0}
			<FeedbackState kind="empty" title="No terms match" description="Try a different search, or create a new term." />
		{:else}
			<FlexibleTable
				rows={data.page.rows}
				{columns}
				rowKey={(term: TermRow) => term.id}
				{cell}
				label="Terms"
				resultLabel={matchCount(data.page.total, "term")}
				manual
				statusColumn="state"
			/>

			{#snippet cell(term: TermRow, columnId: string)}
				{#if columnId === "name"}
					<a
						class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
						href={resolve("/(admin)/admin/terms/[id]", { id: term.id })}
					>
						{term.name}
					</a>
				{:else if columnId === "code"}
					{term.code}
				{:else if columnId === "state"}
					{#if term.archived}
						<StatusBadge label="Archived" tone="neutral" />
					{:else}
						<StatusBadge label={formatStatus(term.state)} />
					{/if}
				{:else if columnId === "starts"}
					<span class="whitespace-nowrap tabular-nums">{formatDate(term.startsAt)}</span>
				{:else if columnId === "ends"}
					<span class="whitespace-nowrap tabular-nums">{formatDate(term.endsAt)}</span>
				{:else if columnId === "sections"}
					<span class="tabular-nums">{formatCount(term.sectionCount, "section")}</span>
				{:else if columnId === "courses"}
					<span class="tabular-nums">{formatCount(term.courseCount, "course")}</span>
				{:else if columnId === "students"}
					<span class="tabular-nums">{formatCount(term.studentCount, "student")}</span>
				{/if}
			{/snippet}
		{/if}

		<Pager basePath="/admin/terms" search={data.search} status={data.archive} params={{ state: data.state }} page={data.page.page} pageCount={data.page.pageCount} size={data.page.size} />
	{:else}
		<FeedbackState kind="error" title="Terms did not load" description={data.terms.message} href="/admin/terms" actionLabel="Retry" />
	{/if}
</div>
