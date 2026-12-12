<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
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
		{ label: "Draft", value: "draft" },
		{ label: "Submitted", value: "submitted" },
		{ label: "Approved", value: "approved" },
		{ label: "Rejected", value: "rejected" },
		{ label: "Closed unapproved", value: "closed_unapproved" },
	];
</script>

<svelte:head>
	<title>Verification cases · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Verification cases"
		description="Company verification cases. Open a case to assign a company manager or reopen it."
	/>

	<FilterBar
		search={data.search}
		searchLabel="Search cases"
		status={data.status}
		statuses={statusOptions}
	/>

	{#if data.cases.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.page.total, "case")}</p>

		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No cases match"
				description="Try a different search or status."
			/>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Company</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Company manager</TableHead>
							<TableHead>Program</TableHead>
							<TableHead>Term</TableHead>
							<TableHead>Submitted</TableHead>
							<TableHead>Age</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.page.rows as verificationCase (verificationCase.id)}
							<TableRow>
								<TableCell class="font-medium">
									<a
										class="underline decoration-transparent underline-offset-4 hover:decoration-current"
										href={`/admin/verification/${verificationCase.id}`}
									>
										{verificationCase.companyName}
									</a>
								</TableCell>
								<TableCell><StatusBadge label={formatStatus(verificationCase.status)} /></TableCell>
								<TableCell>{verificationCase.company_managerName ?? "Unassigned"}</TableCell>
								<TableCell>{verificationCase.programCode}</TableCell>
								<TableCell>{verificationCase.termCode}</TableCell>
								<TableCell>{verificationCase.submittedAt ? formatDate(verificationCase.submittedAt) : "Not submitted"}</TableCell>
								<TableCell>{verificationCase.ageDays} days</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}

		<Pager
			basePath="/admin/verification"
			search={data.search}
			status={data.status}
			page={data.page.page}
			pageCount={data.page.pageCount}
		/>
	{:else}
		<FeedbackState
			kind="error"
			title="Cases did not load"
			description={data.cases.message}
			href="/admin/verification"
			actionLabel="Retry"
		/>
	{/if}
</div>
