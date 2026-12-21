<script lang="ts">
	import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts";
	import FileTextIcon from "@hugeicons/core-free-icons/FileTextIcon";
	import Timer01Icon from "@hugeicons/core-free-icons/Timer01Icon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedStatus = $derived(data.status);

	type DataRequestRow = (typeof data.page.rows)[number];

	const columns = [
		{ id: "student", label: "Student", value: (row: DataRequestRow) => row.studentName },
		{ id: "type", label: "Type", value: (row: DataRequestRow) => formatStatus(row.type) },
		{ id: "status", label: "Status", value: (row: DataRequestRow) => formatStatus(row.status) },
		{ id: "details", label: "Details", value: (row: DataRequestRow) => row.details },
		{ id: "age", label: "Age", value: (row: DataRequestRow) => row.ageSchoolDays },
		{
			id: "submitted",
			label: "Submitted",
			value: (row: DataRequestRow) => formatDateTime(row.createdAt),
		},
		{
			id: "decision",
			label: "Decision",
			value: (row: DataRequestRow) => row.decidedByName ?? "Not decided",
		},
		{
			id: "action",
			label: "Action",
			value: (row: DataRequestRow) => formatStatus(row.status),
		},
	] as const;

	const statusOptions = [
		{ label: "All statuses", value: "" },
		{ label: "Submitted", value: "submitted" },
		{ label: "Approved", value: "approved" },
		{ label: "Rejected", value: "rejected" },
	];
</script>

<svelte:head>
	<title>Data requests · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Data requests"
		description="Privacy data requests from students. Approve or reject a submitted request with a reason."
	/>

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={TriangleAlertIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<FilterBar hasActiveFilters={Boolean(data.status)}>
		<FilterSelect
			name="status"
			label="Status"
			icon={Tag01Icon}
			options={statusOptions}
			bind:value={selectedStatus}
			triggerId="status"
		/>
	</FilterBar>

	{#if data.requests.ok}
		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No data requests match"
				description="Try a different status."
			/>
		{:else}
			{#snippet cell(request: DataRequestRow, columnId: string)}
				{#if columnId === "student"}
					<span class="font-medium">{request.studentName}</span>
				{:else if columnId === "type"}
					<span class="inline-flex items-center gap-1.5">
						<HugeiconsIcon icon={FileTextIcon} class="size-4 text-primary" aria-hidden="true" />
						{formatStatus(request.type)}
					</span>
				{:else if columnId === "status"}
					<StatusBadge label={formatStatus(request.status)} />
				{:else if columnId === "details"}
					<p class="max-w-xs whitespace-pre-wrap">{request.details}</p>
				{:else if columnId === "age"}
					<span class="tabular-nums">{request.ageSchoolDays} school days</span>
					{#if request.overdue}
						<span class="mt-1 flex items-center gap-1.5 text-state-warning-ink">
							<HugeiconsIcon icon={Timer01Icon} class="size-4 shrink-0" aria-hidden="true" />
							<StatusBadge label="Overdue" />
						</span>
					{/if}
				{:else if columnId === "submitted"}
					{formatDateTime(request.createdAt)}
				{:else if columnId === "decision"}
					{#if request.decidedAt}
						{request.decidedByName ?? "Admin"}
						<span class="block text-xs text-muted-foreground">
							{formatDateTime(request.decidedAt)}
						</span>
						{#if request.actionTaken}
							<span class="block text-xs text-muted-foreground">{request.actionTaken}</span>
						{/if}
					{:else}
						<span class="text-muted-foreground">Not decided</span>
					{/if}
				{:else if columnId === "action"}
					{#if request.status === "submitted"}
						<div class="flex flex-wrap gap-2">
							<ConfirmAction
								action="?/decide"
								label="Approve"
								title="Approve this data request?"
								description="The request closes as approved with your reason."
								submitLabel="Approve"
								fields={{
									actionTaken: "Request approved by Admin.",
									decision: "approved",
									id: request.id,
								}}
								reasonLabel="Reason"
								reasonRequired
							/>
							<ConfirmAction
								action="?/decide"
								label="Reject"
								title="Reject this data request?"
								description="The request closes as rejected with your reason."
								submitLabel="Reject"
								fields={{
									actionTaken: "Request rejected by Admin.",
									decision: "rejected",
									id: request.id,
								}}
								reasonLabel="Reason"
								reasonRequired
								variant="destructive"
							/>
						</div>
					{:else}
						<span class="text-muted-foreground">Decided</span>
					{/if}
				{/if}
			{/snippet}

			<FlexibleTable
				rows={data.page.rows}
				{columns}
				rowKey={(row: DataRequestRow) => row.id}
				{cell}
				label="Data requests"
				resultLabel={matchCount(data.page.total, "data request")}
				manual
				statusColumn="status"
			/>
		{/if}

		<Pager
			basePath="/admin/data-requests"
			status={data.status}
			page={data.page.page}
			pageCount={data.page.pageCount} size={data.page.size}
		/>
	{:else}
		<FeedbackState
			kind="error"
			title="Data requests did not load"
			description={data.requests.message}
			href="/admin/data-requests"
			actionLabel="Retry"
		/>
	{/if}
</div>
