<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, formatDateTime, formatStatus } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>{data.company.ok ? data.company.value.name : "Company"} · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.company.ok}
		<PageHeader
			title={data.company.value.name}
			description="Company profile. The Admin reads this record. Company approval stays with the company manager."
		>
			<Button>
				{#snippet render({ props })}
					<a {...props} href="/admin/companies">All companies</a>
				{/snippet}
			</Button>
		</PageHeader>

		<section class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4" aria-label="Company facts">
			<div class="flex flex-wrap items-center gap-2">
				<StatusBadge label={formatStatus(data.company.value.status)} />
				{#if data.company.value.accreditation}
					<StatusBadge label={formatStatus(data.company.value.accreditation)} />
				{/if}
				<span class="text-sm text-muted-foreground">{data.company.value.industry}</span>
			</div>

			<dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Address</dt>
					<dd class="mt-1 text-sm">{data.company.value.address}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Contact name</dt>
					<dd class="mt-1 text-sm">{data.company.value.contactName}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Contact email</dt>
					<dd class="mt-1 text-sm">{data.company.value.contactEmail}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Website</dt>
					<dd class="mt-1 text-sm">{data.company.value.website ?? "Not set"}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Members</dt>
					<dd class="mt-1 text-sm">{formatCount(data.company.value.members, "member")}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Postings</dt>
					<dd class="mt-1 text-sm">{formatCount(data.company.value.postings, "posting")}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Active placements</dt>
					<dd class="mt-1 text-sm">{formatCount(data.company.value.activePlacements, "placement")}</dd>
				</div>
			</dl>

			{#if data.company.value.description}
				<div>
					<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">About</p>
					<p class="mt-1 max-w-3xl text-sm">{data.company.value.description}</p>
				</div>
			{/if}

			{#if data.company.value.rejectionReason}
				<div>
					<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Rejection reason</p>
					<p class="mt-1 max-w-3xl text-sm">{data.company.value.rejectionReason}</p>
				</div>
			{/if}

			{#if data.company.value.suspensionReason}
				<div>
					<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Suspension reason</p>
					<p class="mt-1 max-w-3xl text-sm">{data.company.value.suspensionReason}</p>
				</div>
			{/if}
		</section>

		<section aria-labelledby="company-audit-title">
			<h2 id="company-audit-title" class="text-base font-semibold">Audit history</h2>
			{#if data.audit.ok}
				{#if data.audit.value.length === 0}
					<div class="mt-3">
						<FeedbackState
							kind="empty"
							title="No audit events"
							description="Actions on this company will appear here."
						/>
					</div>
				{:else}
					<div class="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Action</TableHead>
									<TableHead>Outcome</TableHead>
									<TableHead>Actor</TableHead>
									<TableHead>Reason</TableHead>
									<TableHead>When</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{#each data.audit.value as row (row.id)}
									<TableRow>
										<TableCell class="font-medium">{row.action}</TableCell>
										<TableCell><StatusBadge label={formatStatus(row.outcome)} /></TableCell>
										<TableCell>{row.actorName ?? row.actorId ?? "System"}</TableCell>
										<TableCell>{row.reason ?? "No reason recorded"}</TableCell>
										<TableCell>{formatDateTime(row.createdAt)}</TableCell>
									</TableRow>
								{/each}
							</TableBody>
						</Table>
					</div>
				{/if}
			{:else}
				<div class="mt-3">
					<FeedbackState
						kind="error"
						title="Audit history did not load"
						description={data.audit.message}
					/>
				</div>
			{/if}
		</section>
	{:else}
		<FeedbackState
			kind="error"
			title="Company did not load"
			description={data.company.message}
			href="/admin/companies"
			actionLabel="All companies"
		/>
	{/if}
</div>
