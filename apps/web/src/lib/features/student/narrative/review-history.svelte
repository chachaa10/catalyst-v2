<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	interface Props {
		review: {
			historyPage: number;
			hasOlder: boolean;
			mode: string;
			approvedAt: string | null;
			recordedAt: string | null;
			precheckedAt: string | null;
			history: { action: string; reviewedAt: string; revision: number | null; feedback: string | null }[];
		};
	}

	let { review }: Props = $props();

	const titles = new Map([
		["disabled", "Digital pre-check disabled"],
		["required", "Digital pre-check required"],
		["optional", "Digital pre-check optional"],
		["return", "Revision requested"],
		["accept", "Pre-check approved"],
		["record", "Softbound received"],
		["approve", "Final Narrative approved"],
		["revise", "Softbound returned for revision"],
	]);
</script>

<section class="space-y-3 rounded-xl border bg-card p-5">
	<h2 class="text-lg font-semibold">
		{#if review.approvedAt}
			Softbound received and approved
		{:else if review.recordedAt}
			Softbound received · Awaiting approval
		{:else if review.precheckedAt}
			Pre-check approved · Deliver the softbound report
		{:else}
			{titles.get(review.mode)}
		{/if}
	</h2>
	{#if review.recordedAt}
		<p class="text-sm">
			Final delivery recorded {formatStudentDateTime(review.recordedAt)}. Placement completion is separate.
		</p>
	{:else if review.mode === "required" && !review.precheckedAt}
		<p class="text-sm">Submit the PDF and wait for pre-check approval before binding.</p>
	{:else}
		<p class="text-sm">The final PDF is optional. Deliver the printed softbound Narrative to the Adviser.</p>
	{/if}
	{#each review.history as entry (entry)}
		<div class="space-y-1 border-t pt-3 text-sm">
			<p class="font-medium">
				{titles.get(entry.action)}{entry.revision ? ` · Version ${entry.revision}` : ""}
			</p>
			<p class="text-muted-foreground">{formatStudentDateTime(entry.reviewedAt)}</p>
			{#if entry.feedback}<p class="whitespace-pre-wrap break-words">{entry.feedback}</p>{/if}
		</div>
	{/each}
	{#if review.historyPage > 1}<Button variant="link" href={`?history=${review.historyPage - 1}`}>
			Newer history
		</Button>{/if}
	{#if review.hasOlder}<Button variant="link" href={`?history=${review.historyPage + 1}`}>
			Older history
		</Button>{/if}
</section>
