<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import VerificationAssignmentForm from "#lib/features/admin/components/verification-assignment-form.svelte";
	import { reviewStatusLabel } from "#lib/features/admin/verification-presentation.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	const loaded = $derived(await data.deferred);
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

		{#if loaded.assignments.ok}
			{#if loaded.assignments.value.requests.length === 0}
				<FeedbackState
					kind="empty"
					title="No open verification requests"
					description={data.search ? "No request matches the search." : "Open requests will appear here."}
				/>
			{:else}
				<div class="flex flex-col gap-3">
					{#each loaded.assignments.value.requests as row (row.reference)}
						<article
							class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5"
							aria-label={`Verification request for ${row.companyName}`}
						>
							<div class="flex flex-wrap items-center justify-between gap-2">
								<h3 class="text-base font-semibold">{row.companyName}</h3>
								<StatusBadge label={reviewStatusLabel(row.status)} />
							</div>
							<p class="text-sm text-muted-foreground">
								Assigned Auditor: <span class="font-medium text-foreground">{row.assignedAuditorName ?? "Unassigned"}</span>
							</p>
							{#if loaded.assignments.value.auditors.length === 0}
								<p class="text-sm text-muted-foreground">No active Company Auditors are available.</p>
							{:else}
								<VerificationAssignmentForm
									auditors={loaded.assignments.value.auditors}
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
				description={loaded.assignments.message}
				href="/admin/verification"
				actionLabel="Retry"
			/>
		{/if}
	</section>
</div>
