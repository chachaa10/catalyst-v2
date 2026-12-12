<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, formatStatus, matchCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const statusOptions = [
		{ label: "All statuses", value: "" },
		{ label: "Pending", value: "pending" },
		{ label: "Approved", value: "approved" },
		{ label: "Rejected", value: "rejected" },
		{ label: "Suspended", value: "suspended" },
	];
</script>

<svelte:head>
	<title>Companies · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Companies"
		description="Employer companies in the pipeline. Open a company to read its profile."
	/>

	<FilterBar
		search={data.search}
		searchLabel="Search companies"
		status={data.status}
		statuses={statusOptions}
	/>

	{#if data.companies.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.page.total, "company", "companies")}</p>

		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No companies match"
				description="Try a different search or status."
			/>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Name</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Industry</TableHead>
							<TableHead>Accreditation</TableHead>
							<TableHead>Members</TableHead>
							<TableHead>Postings</TableHead>
							<TableHead>Placements</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.page.rows as company (company.id)}
							<TableRow>
								<TableCell class="font-medium">
									<a
										class="underline decoration-transparent underline-offset-4 hover:decoration-current"
										href={`/admin/companies/${company.id}`}
									>
										{company.name}
									</a>
								</TableCell>
								<TableCell><StatusBadge label={formatStatus(company.status)} /></TableCell>
								<TableCell>{company.industry}</TableCell>
								<TableCell>
									{#if company.accreditation}
										<StatusBadge label={formatStatus(company.accreditation)} />
									{:else}
										<span class="text-muted-foreground">Not set</span>
									{/if}
								</TableCell>
								<TableCell>{formatCount(company.members, "member")}</TableCell>
								<TableCell>{formatCount(company.postings, "posting")}</TableCell>
								<TableCell>{formatCount(company.activePlacements, "placement")}</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}

		<Pager
			basePath="/admin/companies"
			search={data.search}
			status={data.status}
			page={data.page.page}
			pageCount={data.page.pageCount}
		/>
	{:else}
		<FeedbackState
			kind="error"
			title="Companies did not load"
			description={data.companies.message}
			href="/admin/companies"
			actionLabel="Retry"
		/>
	{/if}
</div>
