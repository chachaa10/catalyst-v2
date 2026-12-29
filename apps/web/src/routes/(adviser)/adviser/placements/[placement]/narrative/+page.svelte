<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { formatAdviserDateTime } from "#lib/features/adviser/work-records.ts";
	import ReviewHistory from "#lib/features/student/narrative/review-history.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	const review = $derived(data.review);
	const back = $derived(`/adviser/placements/${encodeURIComponent(data.placement)}`);
	let pending = $state(false);

	const submit = () => {
		pending = true;

		return async ({ update }: { update: () => Promise<void> }) => {
			try {
				await update();
			} finally {
				pending = false;
			}
		};
	};
</script>

<svelte:head><title>Narrative review · Adviser · Catalyst</title></svelte:head>

<div class="mx-auto grid w-full max-w-3xl gap-5 p-5">
	<header class="flex flex-wrap items-center justify-between gap-4">
		<div>
			<h1 class="text-2xl font-semibold">Narrative review</h1>
			<p class="text-muted-foreground">{review.student}</p>
		</div>
		<Button href={back} variant="outline">Back to placement</Button>
	</header>
	{#if form?.error}<p role="alert" class="text-sm text-destructive">{form.error}</p>{/if}
	{#if form?.message}<p role="status" class="text-sm font-medium">{form.message}</p>{/if}
	<ReviewHistory {review} />
	{#if review.open && !review.pending && !review.recordedAt && !review.precheckedAt}
		<form action="?/review" method="POST" use:enhance={submit} class="flex flex-wrap items-end gap-3">
			<input type="hidden" name="physicalRevision" value={review.physicalRevision} />
			<input type="hidden" name="revision" value={review.revision} />
			<div class="grid gap-2">
				<Label for="mode">Digital pre-check before binding</Label>
				<NativeSelect.Root id="mode" name="action" value={review.mode}>
					<NativeSelect.Option value="disabled">Disabled</NativeSelect.Option>
					<NativeSelect.Option value="optional">Optional</NativeSelect.Option>
					<NativeSelect.Option value="required">Required</NativeSelect.Option>
				</NativeSelect.Root>
			</div>
			<Button type="submit" variant="outline" disabled={pending} aria-busy={pending}>
				{pending ? "Saving…" : "Save pre-check mode"}
			</Button>
		</form>
	{/if}
	{#each review.files as file (file.documentId)}
		<div class="grid gap-2 rounded-xl border bg-card p-4">
			<h2 class="font-semibold">Version {file.revision} · {formatAdviserDateTime(file.submittedAt)}</h2>
			<Button
				href={`${back}/narrative/${encodeURIComponent(file.documentId)}`}
				variant="link"
				target="_blank"
				rel="noopener"
				class="justify-self-start px-0"
				data-sveltekit-reload
			>
				{file.fileName}
			</Button>
		</div>
	{/each}
	{#if review.open}
		{#if review.canCheck}
			<form action="?/review" method="POST" use:enhance={submit}>
				<input type="hidden" name="physicalRevision" value={review.physicalRevision} />
				<input type="hidden" name="revision" value={review.revision} />
				<Button type="submit" name="action" value="accept" disabled={pending} aria-busy={pending}>
					{pending ? "Saving…" : "Approve pre-check"}
				</Button>
			</form>
		{/if}
		{#if review.canReceive}
			<form
				action="?/review"
				method="POST"
				use:enhance={submit}
				class="grid gap-3 rounded-xl border bg-card p-5"
			>
				<h2 class="text-lg font-semibold">Physical softbound</h2>
				<p class="text-sm">
					Check the signed monthly DTRs, company ID, photographs and all required appendices before approval.
				</p>
				<input type="hidden" name="physicalRevision" value={review.physicalRevision} />
				<input type="hidden" name="revision" value={review.revision} />
				<div class="flex flex-wrap gap-3">
					{#if !review.needsRedelivery}<Button
							type="submit"
							name="action"
							value="approve"
							disabled={pending}
							aria-busy={pending}
						>
							{pending ? "Saving…" : review.recordedAt ? "Approve softbound" : "Receive and approve"}
						</Button>{/if}
					{#if !review.recordedAt}<Button
							type="submit"
							variant="outline"
							name="action"
							value="record"
							disabled={pending}
							aria-busy={pending}
						>
							{pending ? "Recording…" : "Record delivery only"}
						</Button>{/if}
				</div>
			</form>
		{/if}
		{#if (review.pending && !review.precheckedAt) || review.recordedAt}
			<form
				action="?/review"
				method="POST"
				use:enhance={submit}
				class="grid gap-3 rounded-xl border bg-card p-5"
			>
				<input type="hidden" name="physicalRevision" value={review.physicalRevision} />
				<input type="hidden" name="revision" value={review.revision} />
				<Label for="section">Section</Label>
				<Input id="section" name="section" required maxlength={120} />
				{#if form?.fieldErrors?.feedback}<p class="text-destructive">
						{form.fieldErrors.feedback}
					</p>{/if}<Label for="feedback">Revision feedback</Label>
				<Textarea id="feedback" name="feedback" required minlength={5} maxlength={2000} />
				<Label for="comments">General comments (optional)</Label>
				<Textarea id="comments" name="comments" maxlength={1000} />
				<Button
					type="submit"
					variant="outline"
					name="action"
					value={review.recordedAt ? "revise" : "return"}
					disabled={pending}
					aria-busy={pending}
				>
					{pending ? "Requesting…" : "Request revision"}
				</Button>
			</form>
		{:else if review.returned}
			<p>Waiting for the student to resubmit a revised PDF.</p>
		{:else if !review.canReceive}
			<p>Check official credit and the pre-check requirement before recording delivery.</p>
		{/if}
	{/if}
</div>
