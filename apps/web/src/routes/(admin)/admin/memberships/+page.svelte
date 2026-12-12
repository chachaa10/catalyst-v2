<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const statusOptions = [
		{ label: "All statuses", value: "" },
		{ label: "Pending", value: "pending" },
		{ label: "Active", value: "active" },
		{ label: "Revoked", value: "revoked" },
	];
</script>

<svelte:head>
	<title>Memberships · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Memberships"
		description="Employer membership requests. Open a request to approve, reject, or revoke it."
	/>

	<FilterBar
		search={data.search}
		searchLabel="Search memberships"
		status={data.status}
		statuses={statusOptions}
	/>

	{#if data.memberships.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.page.total, "membership")}</p>

		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No memberships match"
				description="Try a different search or status."
			/>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Company</TableHead>
							<TableHead>Person</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Requested</TableHead>
							<TableHead>Decided</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.page.rows as membership (membership.id)}
							<TableRow>
								<TableCell class="font-medium">
									<a
										class="underline decoration-transparent underline-offset-4 hover:decoration-current"
										href={`/admin/memberships/${membership.id}`}
									>
										{membership.companyName}
									</a>
								</TableCell>
								<TableCell>{membership.userName}</TableCell>
								<TableCell><StatusBadge label={formatStatus(membership.status)} /></TableCell>
								<TableCell>{formatDateTime(membership.requestedAt)}</TableCell>
								<TableCell>{membership.decidedAt ? formatDateTime(membership.decidedAt) : "Not decided"}</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}

		<Pager
			basePath="/admin/memberships"
			search={data.search}
			status={data.status}
			page={data.page.page}
			pageCount={data.page.pageCount}
		/>
	{:else}
		<FeedbackState
			kind="error"
			title="Memberships did not load"
			description={data.memberships.message}
			href="/admin/memberships"
			actionLabel="Retry"
		/>
	{/if}
</div>
