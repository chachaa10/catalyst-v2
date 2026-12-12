<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDate, formatStatus, matchCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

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

		params.set("page", String(target));

		return `/admin/placements?${params.toString()}`;
	};
</script>

<svelte:head>
	<title>Placements · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Placements"
		description="Student placements at host companies. Open a placement to end it or reassign its adviser."
	/>

	<FilterBar
		search={data.search}
		searchLabel="Search placements"
		status={data.status}
		statuses={statusOptions}
	/>

	{#if data.ending > 0}
		<p class="text-sm text-muted-foreground">
			Showing active placements that end within {data.ending} days.
		</p>
	{/if}

	{#if data.placements.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.page.total, "placement")}</p>

		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No placements match"
				description="Try a different search or status."
			/>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Student</TableHead>
							<TableHead>Company</TableHead>
							<TableHead>Adviser</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Starts</TableHead>
							<TableHead>Ends</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.page.rows as placement (placement.id)}
							<TableRow>
								<TableCell class="font-medium">
									<a
										class="underline decoration-transparent underline-offset-4 hover:decoration-current"
										href={`/admin/placements/${placement.id}`}
									>
										{placement.studentCode}
									</a>
								</TableCell>
								<TableCell>{placement.companyName}</TableCell>
								<TableCell>{placement.adviserName}</TableCell>
								<TableCell><StatusBadge label={formatStatus(placement.status)} /></TableCell>
								<TableCell>{formatDate(placement.startsAt)}</TableCell>
								<TableCell>{formatDate(placement.endsAt)}</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}

		{#if data.page.pageCount > 1}
			<div class="flex flex-wrap items-center gap-3">
				{#if data.page.page > 1}
					<Button>
						{#snippet render({ props })}
							<a {...props} href={hrefFor(data.page.page - 1)}>Previous</a>
						{/snippet}
					</Button>
				{/if}
				<span class="text-sm text-muted-foreground">
					Page {data.page.page} of {data.page.pageCount}
				</span>
				{#if data.page.page < data.page.pageCount}
					<Button>
						{#snippet render({ props })}
							<a {...props} href={hrefFor(data.page.page + 1)}>Next</a>
						{/snippet}
					</Button>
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
