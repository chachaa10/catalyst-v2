<script lang="ts">
	import { resolve } from "$app/paths";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatDate, formatStatus, matchCount } from "#lib/admin/format.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type VerificationRow = (typeof data.page.rows)[number];

	const columns = [
		{ id: "company", label: "Company", value: (row: VerificationRow) => row.companyName },
		{ id: "status", label: "Status", value: (row: VerificationRow) => formatStatus(row.status) },
		{
			id: "company_manager",
			label: "Company manager",
			value: (row: VerificationRow) => row.company_managerName ?? "Unassigned",
		},
		{ id: "program", label: "Program", value: (row: VerificationRow) => row.programCode },
		{ id: "term", label: "Term", value: (row: VerificationRow) => row.termCode },
		{
			id: "submitted",
			label: "Submitted",
			value: (row: VerificationRow) => (row.submittedAt ? formatDate(row.submittedAt) : "Not submitted"),
		},
		{ id: "age", label: "Age", align: "right", value: (row: VerificationRow) => row.ageDays },
	] as const;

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

<div class="flex flex-col gap-4">
	<PageHeader
		title="Verification cases"
		description="Company verification cases. Open a case to assign a company manager or reopen it."
	/>

	<FilterBar
		search={data.search}
		searchLabel="Search cases (optional)"
		searchPlaceholder="Search cases…"
		status={data.status}
		statuses={statusOptions}
	/>

	{#if data.cases.ok}
		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No cases match"
				description="Try a different search or status."
			/>
		{:else}
			{#snippet cell(verificationCase: VerificationRow, columnId: string)}
				{#if columnId === "company"}
					<a
						class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						href={resolve("/(admin)/admin/verification/[id]", { id: verificationCase.id })}
					>
						{verificationCase.companyName}
					</a>
				{:else if columnId === "status"}
					<StatusBadge label={formatStatus(verificationCase.status)} />
				{:else if columnId === "company_manager"}
					{#if verificationCase.company_managerName}
						{verificationCase.company_managerName}
					{:else}
						<span class="text-muted-foreground">Unassigned</span>
					{/if}
				{:else if columnId === "program"}
					{verificationCase.programCode}
				{:else if columnId === "term"}
					{verificationCase.termCode}
				{:else if columnId === "submitted"}
					{#if verificationCase.submittedAt}
						{formatDate(verificationCase.submittedAt)}
					{:else}
						<span class="text-muted-foreground">Not submitted</span>
					{/if}
				{:else if columnId === "age"}
					{verificationCase.ageDays} days
				{/if}
			{/snippet}

			<FlexibleTable
				rows={data.page.rows}
				{columns}
				rowKey={(row: VerificationRow) => row.id}
				{cell}
				label="Verification cases"
				resultLabel={matchCount(data.page.total, "case")}
				manual
				statusColumn="status"
			/>
		{/if}

		<Pager
			basePath="/admin/verification"
			search={data.search}
			status={data.status}
			page={data.page.page}
			pageCount={data.page.pageCount} size={data.page.size}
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
