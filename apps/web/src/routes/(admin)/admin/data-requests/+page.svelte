<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedStatus = $state(data.status);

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

<div class="flex flex-col gap-6">
	<PageHeader
		title="Data requests"
		description="Privacy data requests from students. Approve or reject a submitted request with a reason."
	/>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<form method="GET" class="flex flex-wrap items-end gap-3">
		<Field>
			<FieldLabel for="status">Status</FieldLabel>
			<Select.Root type="single" name="status" bind:value={selectedStatus}>
				<Select.Trigger id="status" aria-label="Status">
					<Select.Value />
				</Select.Trigger>
				<Select.Content>
					{#each statusOptions as option (option.value)}
						<Select.Item value={option.value}>{option.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</Field>
		<Button type="submit" variant="outline">Filter</Button>
	</form>

	{#if data.requests.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.page.total, "data request")}</p>

		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No data requests match"
				description="Try a different status."
			/>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Student</TableHead>
							<TableHead>Type</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Details</TableHead>
							<TableHead>Age</TableHead>
							<TableHead>Submitted</TableHead>
							<TableHead>Decision</TableHead>
							<TableHead>Action</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.page.rows as request (request.id)}
							<TableRow>
								<TableCell class="font-medium">{request.studentName}</TableCell>
								<TableCell>{formatStatus(request.type)}</TableCell>
								<TableCell><StatusBadge label={formatStatus(request.status)} /></TableCell>
								<TableCell class="max-w-xs">
									<p class="whitespace-pre-wrap">{request.details}</p>
								</TableCell>
								<TableCell>
									{request.ageSchoolDays} school days
									{#if request.overdue}
										<span class="block"><StatusBadge label="Overdue" /></span>
									{/if}
								</TableCell>
								<TableCell>{formatDateTime(request.createdAt)}</TableCell>
								<TableCell>
									{#if request.decidedAt}
										{request.decidedByName ?? "Admin"}
										<span class="block text-xs text-muted-foreground">
											{formatDateTime(request.decidedAt)}
										</span>
										{#if request.actionTaken}
											<span class="block text-xs text-muted-foreground">{request.actionTaken}</span>
										{/if}
									{:else}
										Not decided
									{/if}
								</TableCell>
								<TableCell>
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
								</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}

		<Pager
			basePath="/admin/data-requests"
			status={data.status}
			page={data.page.page}
			pageCount={data.page.pageCount}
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
