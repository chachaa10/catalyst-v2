<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus } from "#lib/admin/format.ts";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ScaleIcon from "@hugeicons/core-free-icons/ScaleIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import UserRoundIcon from "@hugeicons/core-free-icons/UserRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
</script>

<svelte:head>
	<title>Membership · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.membership.ok}
		<PageHeader
			title={data.membership.value.companyName}
			description="Membership request from an employer account."
		>
			<Button variant="outline" href="/admin/memberships">
				<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4 rtl:-scale-x-100" aria-hidden="true" />
				All memberships
			</Button>
		</PageHeader>

		{#if form?.error}
			<p
				class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm text-state-danger-ink"
				role="alert"
			>
				<HugeiconsIcon icon={TriangleAlertIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				<span>{form.error}</span>
			</p>
		{/if}

		<section class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Membership facts">
			<div class="flex items-center gap-2.5">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary" aria-hidden="true">
					<HugeiconsIcon icon={UserRoundIcon} class="size-4" />
				</span>
				<h2 class="text-base font-semibold">Membership details</h2>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<StatusBadge label={formatStatus(data.membership.value.status)} />
				<span class="text-sm text-muted-foreground">{data.membership.value.userName}</span>
			</div>

			<dl class="grid gap-3 sm:grid-cols-2">
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Requested</dt>
					<dd class="mt-1 text-sm tabular-nums">{formatDateTime(data.membership.value.requestedAt)}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Decided</dt>
					<dd class="mt-1 text-sm tabular-nums">
						{#if data.membership.value.decidedAt}
							{formatDateTime(data.membership.value.decidedAt)}
						{:else}
							<span class="text-muted-foreground">Not decided</span>
						{/if}
					</dd>
				</div>
			</dl>

			{#if data.membership.value.reason}
				<div>
					<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Decision reason</p>
					<p class="mt-1 max-w-3xl text-sm">{data.membership.value.reason}</p>
				</div>
			{/if}
		</section>

		{#if data.membership.value.status === "pending" || data.membership.value.status === "active"}
			<section class="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Decide membership">
				<div class="flex items-center gap-2.5">
					<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-state-info-ink/30 bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={ScaleIcon} class="size-4" />
					</span>
					<h2 class="text-base font-semibold">Decide</h2>
				</div>
				<p class="text-sm text-muted-foreground">Rejection and revocation need a reason.</p>
				<div class="flex flex-wrap gap-2">
					<ConfirmAction
						action="?/decide"
						label="Approve"
						title="Approve this membership?"
						description="The employer account gains access to this company."
						submitLabel="Approve"
						fields={{ decision: "approve", membershipId: data.membership.value.id }}
					/>
					<ConfirmAction
						action="?/decide"
						label="Reject"
						title="Reject this membership?"
						description="The request closes with your reason."
						submitLabel="Reject"
						fields={{ decision: "reject", membershipId: data.membership.value.id }}
						reasonLabel="Reason"
						reasonRequired
						variant="destructive"
					/>
					{#if data.membership.value.status === "active"}
						<ConfirmAction
							action="?/decide"
							label="Revoke"
							title="Revoke this membership?"
							description="The employer account loses access to this company."
							submitLabel="Revoke"
							fields={{ decision: "revoke", membershipId: data.membership.value.id }}
							reasonLabel="Reason"
							reasonRequired
							variant="destructive"
						/>
					{/if}
				</div>
			</section>
		{/if}
	{:else}
		<FeedbackState
			kind="error"
			title="Membership did not load"
			description={data.membership.message}
			href="/admin/memberships"
			actionLabel="All memberships"
		/>
	{/if}
</div>
