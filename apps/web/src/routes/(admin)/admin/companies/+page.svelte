<script lang="ts">
	import { resolve } from "$app/paths";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FilterBar from "#lib/components/shared/filter-bar.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import Pager from "#lib/components/shared/pager.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import { formatCount, formatStatus, matchCount } from "#lib/features/admin/format.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	type CompanyRow = (typeof loaded.page.rows)[number];

	const columns = [
		{ id: "name", label: "Name", value: (company: CompanyRow) => company.name },
		{ id: "status", label: "Status", value: (company: CompanyRow) => formatStatus(company.status) },
		{ id: "industry", label: "Industry", value: (company: CompanyRow) => company.industry },
		{
			id: "accreditation",
			label: "Accreditation",
			value: (company: CompanyRow) => (company.accreditation ? formatStatus(company.accreditation) : "Not set"),
		},
		{ id: "members", label: "Members", align: "right", value: (company: CompanyRow) => company.members },
		{ id: "postings", label: "Postings", align: "right", value: (company: CompanyRow) => company.postings },
		{
			id: "placements",
			label: "Placements",
			align: "right",
			value: (company: CompanyRow) => company.activePlacements,
		},
	] as const;

	const statusOptions = [
		{ label: "All statuses", value: "" },
		{ label: "Pending", value: "pending" },
		{ label: "Approved", value: "approved" },
		{ label: "Rejected", value: "rejected" },
	];
</script>

<svelte:head>
	<title>Companies · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Companies"
		description="Employer companies in the pipeline. Open a company to read its profile."
	/>

	<FilterBar
		search={data.search}
		searchLabel="Search companies (optional)"
		searchPlaceholder="Search companies…"
		status={data.status}
		statuses={statusOptions}
	/>

	{#if loaded.companies.ok}
		{#if loaded.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No companies match"
				description="Try a different search or status."
			/>
		{:else}
			{#snippet cell(company: CompanyRow, columnId: string)}
				{#if columnId === "name"}
					<a
						class="inline-flex items-center gap-1.5 font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						href={resolve("/(admin)/admin/companies/[id]", { id: company.id })}
					>
						<HugeiconsIcon icon={Building02Icon} class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
						{company.name}
					</a>
				{:else if columnId === "status"}
					<StatusBadge label={formatStatus(company.status)} />
				{:else if columnId === "industry"}
					{company.industry}
				{:else if columnId === "accreditation"}
					{#if company.accreditation}
						<StatusBadge label={formatStatus(company.accreditation)} />
					{:else}
						<span class="text-muted-foreground">Not set</span>
					{/if}
				{:else if columnId === "members"}
					{formatCount(company.members, "member")}
				{:else if columnId === "postings"}
					{formatCount(company.postings, "posting")}
				{:else if columnId === "placements"}
					{formatCount(company.activePlacements, "placement")}
				{/if}
			{/snippet}


			<DataTable
				rows={loaded.page.rows}
				{columns}
				rowKey={(company: CompanyRow) => company.id}
				{cell}
				label="Companies"
				resultLabel={matchCount(loaded.page.total, "company", "companies")}
				manual
				statusColumn="status"
			/>
		{/if}

		<Pager
			basePath="/admin/companies"
			search={data.search}
			status={data.status}
			page={loaded.page.page}
			pageCount={loaded.page.pageCount} size={loaded.page.size}
		/>
	{:else}
		<FeedbackState
			kind="error"
			title="Companies did not load"
			description={loaded.companies.message}
			href="/admin/companies"
			actionLabel="Retry"
		/>
	{/if}
</div>
