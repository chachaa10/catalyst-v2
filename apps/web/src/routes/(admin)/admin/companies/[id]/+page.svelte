<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import HistoryIcon from "@hugeicons/core-free-icons/HistoryIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatCount, formatDateTime, formatStatus } from "#lib/admin/format.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type AuditRow = Extract<typeof data.audit, { ok: true }>["value"][number];

	const columns = [
		{ id: "action", label: "Action", value: (row: AuditRow) => row.action },
		{ id: "outcome", label: "Outcome", value: (row: AuditRow) => formatStatus(row.outcome) },
		{
			id: "actor",
			label: "Actor",
			value: (row: AuditRow) => row.actorName ?? row.actorId ?? "System",
		},
		{
			id: "reason",
			label: "Reason",
			value: (row: AuditRow) => row.reason ?? "No reason recorded",
		},
		{
			id: "when",
			label: "When",
			value: (row: AuditRow) => formatDateTime(row.createdAt),
		},
	] as const;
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
			<Button variant="outline" href="/admin/companies">
				<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4 rtl:-scale-x-100" aria-hidden="true" />
				All companies
			</Button>
		</PageHeader>

		<section class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Company facts">
			<div class="flex items-center gap-2.5">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary" aria-hidden="true">
					<HugeiconsIcon icon={Building02Icon} class="size-4" />
				</span>
				<h2 class="text-base font-semibold">Company details</h2>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<StatusBadge label={formatStatus(data.company.value.status)} />
				{#if data.company.value.accreditation}
					<StatusBadge label={formatStatus(data.company.value.accreditation)} />
				{/if}
				<span class="text-sm text-muted-foreground">{data.company.value.industry}</span>
			</div>

			<dl class="grid gap-3 sm:grid-cols-2">
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Address</dt>
					<dd class="mt-1 text-sm break-words">{data.company.value.address}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Contact name</dt>
					<dd class="mt-1 text-sm">{data.company.value.contactName}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Contact email</dt>
					<dd class="mt-1 text-sm">{data.company.value.contactEmail}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Website</dt>
					<dd class="mt-1 text-sm">{data.company.value.website ?? "Not set"}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Members</dt>
					<dd class="mt-1 text-sm tabular-nums">{formatCount(data.company.value.members, "member")}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Postings</dt>
					<dd class="mt-1 text-sm tabular-nums">{formatCount(data.company.value.postings, "posting")}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Active placements</dt>
					<dd class="mt-1 text-sm tabular-nums">{formatCount(data.company.value.activePlacements, "placement")}</dd>
				</div>
			</dl>

			{#if data.company.value.description}
				<div>
					<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">About</p>
					<p class="mt-1 max-w-3xl text-sm">{data.company.value.description}</p>
				</div>
			{/if}

			{#if data.company.value.rejectionReason}
				<div class="rounded-lg border border-state-warning-ink/30 bg-state-warning-soft px-3 py-2.5">
					<p class="text-xs font-semibold tracking-wide text-state-warning-ink uppercase">Rejection reason</p>
					<p class="mt-1 max-w-3xl text-sm">{data.company.value.rejectionReason}</p>
				</div>
			{/if}

			{#if data.company.value.suspensionReason}
				<div class="rounded-lg border border-state-danger-ink/30 bg-state-danger-soft px-3 py-2.5">
					<p class="text-xs font-semibold tracking-wide text-state-danger-ink uppercase">Suspension reason</p>
					<p class="mt-1 max-w-3xl text-sm">{data.company.value.suspensionReason}</p>
				</div>
			{/if}
		</section>

		<section class="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Representative access">
			<div class="flex flex-wrap items-center gap-2">
				<h2 class="text-base font-semibold">Representative access</h2>
				{#if data.company.value.vacantAt}
					<StatusBadge label="Representative vacancy" tone="warning" />
				{/if}
			</div>
			{#if data.company.value.vacantAt}
				<p class="text-sm text-muted-foreground">
					Recruitment is paused until an eligible successor is approved. Company verification, placements and history stay intact.
				</p>
				{#if data.company.value.vacancyReason}
					<p class="text-sm">{data.company.value.vacancyReason}</p>
				{/if}
			{:else if data.company.value.representativeUserId}
				<p class="text-sm">
					{data.company.value.representativeName ?? "Representative"} · {data.company.value.representativeEmail ?? "No email"}
				</p>
				<ConfirmAction
					action="?/deactivateRepresentative"
					label="Deactivate representative"
					title="Deactivate this company representative?"
					description="The representative loses access and recruitment pauses. Company verification, placements, applications and history stay intact."
					submitLabel="Deactivate representative"
					fields={{ userId: data.company.value.representativeUserId }}
					reasonLabel="Reason"
					reasonRequired
					variant="destructive"
				/>
			{:else}
				<p class="text-sm text-muted-foreground">No active representative is recorded.</p>
			{/if}
		</section>

		<section aria-labelledby="company-audit-title">
			<div class="flex items-center gap-2.5">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-state-info-ink/30 bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={HistoryIcon} class="size-4" />
				</span>
				<h2 id="company-audit-title" class="text-base font-semibold">Audit history</h2>
			</div>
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
					<div class="mt-3">
						{#snippet cell(row: AuditRow, columnId: string)}
							{#if columnId === "action"}
								<span class="font-medium">{row.action}</span>
							{:else if columnId === "outcome"}
								<StatusBadge label={formatStatus(row.outcome)} />
							{:else if columnId === "actor"}
								{row.actorName ?? row.actorId ?? "System"}
							{:else if columnId === "reason"}
								{#if row.reason}
									{row.reason}
								{:else}
									<span class="text-muted-foreground">No reason recorded</span>
								{/if}
							{:else if columnId === "when"}
								{formatDateTime(row.createdAt)}
							{/if}
						{/snippet}

						<FlexibleTable
							rows={data.audit.value}
							{columns}
							rowKey={(row: AuditRow) => row.id}
							{cell}
							label="Company audit history"
							statusColumn="outcome"
						/>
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
