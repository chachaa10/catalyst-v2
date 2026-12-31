<script lang="ts">
	import { enhance } from "$app/forms";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { formatAdviserDateTime, formatAdviserMinutes } from "#lib/features/adviser/work-records.ts";
	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	const review = $derived(data.review);
	let pending = $state(false);
</script>

<svelte:head><title>Completion review · Adviser · Catalyst</title></svelte:head>
<div class="flex flex-col gap-5">
	<PageHeader title="Completion review · {review.student}">
		<Button
			variant="outline"
			href={`/adviser/placements/${encodeURIComponent(data.placement)}`}
		>
			Back to placement
		</Button>
	</PageHeader>
	{#if form?.error}<p role="alert" class="text-destructive">{form.error}</p>{/if}
	{#if form?.message}<p role="status">{form.message}</p>{/if}
	<section class="space-y-3 rounded-xl border bg-card p-5 text-sm">
		<p>Official credit · {formatAdviserMinutes(review.credit.officialMinutes)}</p>
		{#if review.date}<p>Final Narrative recorded · {review.date}</p>{/if}
		{#if review.completed}
			<h2 class="text-lg font-semibold">Completed · Read-only</h2>
			<p>Confirmed {formatAdviserDateTime(review.completed)}</p>
		{:else}
			<h2 class="text-lg font-semibold">
				{review.ready ? "Pending completion review" : "Remaining requirements"}
			</h2>
			<ul class="list-disc space-y-1 ps-5">
				{#each review.blockers as item (item)}<li>{item}</li>{/each}
			</ul>
			{#if !review.ledger || review.ready}
				{#key review.ledger}
					<form
						action="?/review"
						method="POST"
						class="space-y-4"
						use:enhance={() => {
							pending = true;
							return async ({ update }) => {
								pending = false;
								await update();
							};
						}}
					>
						<input type="hidden" name="decision" value={review.ledger ? "complete" : "ledger"} />
						<Label>
							<Checkbox name="confirm" value="yes" required />{review.ledger
								? "I confirm completion is permanent and locks all academic records."
								: "I reviewed and approve the physical Apprentice Ledger."}
						</Label>{#if form?.fieldErrors?.confirm}<p class="text-destructive">
								{form.fieldErrors.confirm}
							</p>{/if}
						<Button type="submit" disabled={pending} aria-busy={pending}>
							{pending ? "Recording…" : review.ledger ? "Mark as Completed" : "Approve Ledger"}
						</Button>
					</form>
				{/key}
			{/if}
		{/if}
	</section>
</div>
