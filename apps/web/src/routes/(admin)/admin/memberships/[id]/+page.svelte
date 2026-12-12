<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus } from "#lib/admin/format.ts";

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
			<Button>
				{#snippet render({ props })}
					<a {...props} href="/admin/memberships">All memberships</a>
				{/snippet}
			</Button>
		</PageHeader>

		{#if form?.error}
			<p
				class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
				role="alert"
			>
				{form.error}
			</p>
		{/if}

		<section class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4" aria-label="Membership facts">
			<div class="flex flex-wrap items-center gap-2">
				<StatusBadge label={formatStatus(data.membership.value.status)} />
				<span class="text-sm text-muted-foreground">{data.membership.value.userName}</span>
			</div>

			<dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Requested</dt>
					<dd class="mt-1 text-sm">{formatDateTime(data.membership.value.requestedAt)}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Decided</dt>
					<dd class="mt-1 text-sm">
						{data.membership.value.decidedAt ? formatDateTime(data.membership.value.decidedAt) : "Not decided"}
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
			<section class="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-4" aria-label="Decide membership">
				<h2 class="text-base font-semibold">Decide</h2>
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
