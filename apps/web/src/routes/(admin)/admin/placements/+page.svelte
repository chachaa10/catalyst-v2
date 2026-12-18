<script lang="ts">
	import { resolve } from "$app/paths";
	import { Button } from "#lib/components/ui/button/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterInput from "#lib/admin/components/filter-input.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatDate, formatStatus, matchCount } from "#lib/admin/format.ts";
	import CalendarClockIcon from "@hugeicons/core-free-icons/CalendarClockIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type PlacementRow = (typeof data.page.rows)[number];

	const columns = [
		{ id: "student", label: "Student", value: (row: PlacementRow) => row.studentCode },
		{ id: "company", label: "Company", value: (row: PlacementRow) => row.companyName },
		{ id: "adviser", label: "Adviser", value: (row: PlacementRow) => row.adviserName },
		{ id: "status", label: "Status", value: (row: PlacementRow) => formatStatus(row.status) },
		{ id: "starts", label: "Starts", value: (row: PlacementRow) => formatDate(row.startsAt) },
		{ id: "ends", label: "Ends", value: (row: PlacementRow) => formatDate(row.endsAt) },
	] as const;

	const statusOptions = [
		{ label: "All statuses", value: "" },
		{ label: "Active", value: "active" },
		{ label: "Completed", value: "completed" },
		{ label: "Ended", value: "ended" },
	];

	const hrefFor = (target: number) => {
		const params = new URLSearchParams();

		if (data.search) {
			params.set("search", data.search);
		}

		if (data.status) {
			params.set("status", data.status);
		}

		if (data.ending > 0) {
			params.set("ending", String(data.ending));
		}

		params.set("size", String(data.page.size));
		params.set("page", String(target));

		return `/admin/placements?${params.toString()}`;
	};
</script>

<svelte:head>
	<title>Placements · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Placements"
		description="Student placements at host companies. Open a placement to end it or reassign its adviser."
	/>

	<FilterBar
		search={data.search}
		searchLabel="Search placements (optional)"
		searchPlaceholder="Search placements…"
		status={data.status}
		statuses={statusOptions}
		hasActiveFilters={data.ending > 0}
	>
		<FilterInput
			name="ending"
			label="Ending within (days)"
			icon={CalendarClockIcon}
			type="number"
			min="1"
			step="1"
			inputmode="numeric"
			value={data.ending > 0 ? String(data.ending) : ""}
			placeholder="Any time"
		/>
	</FilterBar>

	{#if data.ending > 0}
		<p class="flex items-start gap-2.5 rounded-xl border border-state-warning-ink/30 bg-state-warning-soft px-4 py-3 text-sm text-state-warning-ink" role="status">
			<HugeiconsIcon icon={CalendarClockIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>Showing active placements that end within {data.ending} days.</span>
		</p>
	{/if}

	{#if data.placements.ok}
		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No placements match"
				description="Try a different search or status."
			/>
		{:else}
			{#snippet cell(placement: PlacementRow, columnId: string)}
				{#if columnId === "student"}
					<a
						class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						href={resolve("/(admin)/admin/placements/[id]", { id: placement.id })}
					>
						{placement.studentCode}
					</a>
				{:else if columnId === "company"}
					{placement.companyName}
				{:else if columnId === "adviser"}
					{placement.adviserName}
				{:else if columnId === "status"}
					<StatusBadge label={formatStatus(placement.status)} />
				{:else if columnId === "starts"}
					{formatDate(placement.startsAt)}
				{:else if columnId === "ends"}
					{formatDate(placement.endsAt)}
				{/if}
			{/snippet}

			<FlexibleTable
				rows={data.page.rows}
				{columns}
				rowKey={(row: PlacementRow) => row.id}
				{cell}
				label="Placements"
				resultLabel={matchCount(data.page.total, "placement")}
				manual
				statusColumn="status"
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
			title="Placements did not load"
			description={data.placements.message}
			href="/admin/placements"
			actionLabel="Retry"
		/>
	{/if}
</div>
