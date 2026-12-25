<script lang="ts">
	import { resolve } from "$app/paths";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import VerificationAssignmentForm from "#lib/admin/components/verification-assignment-form.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatStatus, matchCount } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	type VerificationRow = (typeof data.page.rows)[number];


	const reviewStatusLabels = {
		approved: "Approved",
		rejected: "Rejected",
		resubmitted: "Resubmitted",
		revision: "Awaiting revision",
		reviewing: "Under review",
		submitted: "Submitted",
		withdrawn: "Withdrawn",
	};

	const columns = [
		{ id: "company", label: "Company", value: (row: VerificationRow) => row.companyName },
		{ id: "status", label: "Status", value: (row: VerificationRow) => formatStatus(row.status) },
		{
			id: "auditor",
			label: "Company Auditor",
			value: (row: VerificationRow) => row.company_managerName ?? "Unassigned",
		},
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
	<title>Verification assignments · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Verification assignments"
		description="Reassign verification work. Only company name, assigned Auditor and review status are shown."
	/>

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<section
		id="verification-assignments"
		aria-labelledby="verification-assignments-title"
		class="flex scroll-mt-6 flex-col gap-4"
	>
		<div>
			<h2 id="verification-assignments-title" class="text-base font-semibold">Open verification requests</h2>
			<p class="text-sm text-muted-foreground">
				Choose another active Company Auditor to take over an open request.
			</p>
		</div>

		{#if data.assignments.ok}
			{#if data.assignments.value.requests.length === 0}
				<FeedbackState
					kind="empty"
					title="No open verification requests"
					description={data.search ? "No request matches the search." : "Open requests will appear here."}
				/>
			{:else}
				<div class="flex flex-col gap-3">
					{#each data.assignments.value.requests as row (row.reference)}
						<article
							class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5"
							aria-label={`Verification request for ${row.companyName}`}
						>
							<div class="flex flex-wrap items-center justify-between gap-2">
								<h3 class="text-base font-semibold">{row.companyName}</h3>
								<StatusBadge label={reviewStatusLabels[row.status] ?? formatStatus(row.status)} />
							</div>
							<p class="text-sm text-muted-foreground">
								Assigned Auditor: <span class="font-medium text-foreground">{row.assignedAuditorName ?? "Unassigned"}</span>
							</p>
							{#if data.assignments.value.auditors.length === 0}
								<p class="text-sm text-muted-foreground">No active Company Auditors are available.</p>
							{:else}
								<VerificationAssignmentForm
									auditors={data.assignments.value.auditors}
									companyName={row.companyName}
									reference={row.reference}
								/>
							{/if}
						</article>
					{/each}
				</div>
			{/if}
		{:else}
			<FeedbackState
				kind="error"
				title="Verification assignments did not load"
				description={data.assignments.message}
				href="/admin/verification"
				actionLabel="Retry"
			/>
		{/if}
	</section>

	<section aria-labelledby="verification-cases-title" class="flex flex-col gap-4">
		<h2 id="verification-cases-title" class="text-base font-semibold">Company verification cases</h2>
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
					{:else if columnId === "auditor"}
						{#if verificationCase.company_managerName}
							{verificationCase.company_managerName}
						{:else}
							<span class="text-muted-foreground">Unassigned</span>
						{/if}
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
	</section>
</div>
