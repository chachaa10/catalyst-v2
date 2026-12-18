<script lang="ts">
	import { resolve } from "$app/paths";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type MembershipRow = (typeof data.page.rows)[number];

	const columns = [
		{ id: "company", label: "Company", value: (row: MembershipRow) => row.companyName },
		{ id: "person", label: "Person", value: (row: MembershipRow) => row.userName },
		{ id: "status", label: "Status", value: (row: MembershipRow) => formatStatus(row.status) },
		{
			id: "requested",
			label: "Requested",
			value: (row: MembershipRow) => formatDateTime(row.requestedAt),
		},
		{
			id: "decided",
			label: "Decided",
			value: (row: MembershipRow) => (row.decidedAt ? formatDateTime(row.decidedAt) : "Not decided"),
		},
	] as const;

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

<div class="flex flex-col gap-4">
	<PageHeader
		title="Memberships"
		description="Employer membership requests. Open a request to approve, reject, or revoke it."
	/>

	<FilterBar
		search={data.search}
		searchLabel="Search memberships (optional)"
		searchPlaceholder="Search memberships…"
		status={data.status}
		statuses={statusOptions}
	/>

	{#if data.memberships.ok}
		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No memberships match"
				description="Try a different search or status."
			/>
		{:else}
			{#snippet cell(membership: MembershipRow, columnId: string)}
				{#if columnId === "company"}
					<a
						class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
						href={resolve("/(admin)/admin/memberships/[id]", { id: membership.id })}
					>
						{membership.companyName}
					</a>
				{:else if columnId === "person"}
					{membership.userName}
				{:else if columnId === "status"}
					<StatusBadge label={formatStatus(membership.status)} />
				{:else if columnId === "requested"}
					{formatDateTime(membership.requestedAt)}
				{:else if columnId === "decided"}
					{#if membership.decidedAt}
						{formatDateTime(membership.decidedAt)}
					{:else}
						<span class="text-muted-foreground">Not decided</span>
					{/if}
				{/if}
			{/snippet}

			<FlexibleTable
				rows={data.page.rows}
				{columns}
				rowKey={(row: MembershipRow) => row.id}
				{cell}
				label="Memberships"
				resultLabel={matchCount(data.page.total, "membership")}
				manual
				statusColumn="status"
			/>
		{/if}

		<Pager
			basePath="/admin/memberships"
			search={data.search}
			status={data.status}
			page={data.page.page}
			pageCount={data.page.pageCount} size={data.page.size}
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
