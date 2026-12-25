<script lang="ts">
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import { enhance } from "$app/forms";
	import type { SubmitFunction } from "$app/forms";

	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import { authorityFieldLabel } from "#lib/features/role-home/authority-presentation.ts";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { settle } from "#lib/settle.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	const review = $derived(data.review);

	let pending = $state("");
	let actionError = $state("");

	const runAction: (name: string) => SubmitFunction =
		(name) =>
		() => {
			pending = name;
			actionError = "";

			return async ({ update }) => {
				const outcome = await settle(() => update({ reset: false }));
				pending = "";

				if (!outcome.ok) {
					actionError = "The action could not be completed. Try again.";
				}
			};
		};
</script>

<svelte:head>
	<title>Review company request · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
	<section class="grid min-w-0 gap-4 wrap-anywhere">
		<h2 class="text-xl font-semibold">Review company request</h2>
		{#if actionError}
			<p role="alert" class="text-sm text-state-danger-ink">{actionError}</p>
		{/if}
		{#if form?.error}
			<p role="alert" class="text-sm text-state-danger-ink">{form.error}</p>
			{#if "fieldErrors" in form && form.fieldErrors}
				<ul role="alert" class="list-disc pl-5 text-sm text-state-danger-ink">
					{#each Object.entries(form.fieldErrors) as [field, text] (field)}
						<li>{text}</li>
					{/each}
				</ul>
			{/if}
		{:else if form?.message}
			<p role="status">{form.message}</p>
		{/if}
		{#if review}
			<h3 class="font-semibold">{review.company}</h3>
			<p>Requested by {review.applicant}</p>
			<p>
				{authorityFieldLabel(review.field)}
				{review.value ? `: ${review.value}` : ""}
			</p>
			{#if review.kind === "change" && review.from}
				<p>Current approved value: {review.from}</p>
			{/if}
			{#if review.kind === "replacement"}
				<p>
					Approval transfers company access and signs out the current
					representative.
				</p>
			{/if}
			{#if review.reason}
				<p>Reason: {review.reason}</p>
			{/if}
			<img
				alt="Supporting evidence"
				class="h-96 w-full object-contain"
				src={`data:image/jpeg;base64,${review.evidence}`}
			/>
			<form method="POST" action={`?/decision&reference=${encodeURIComponent(data.query)}`} class="grid gap-3" use:enhance={runAction("decision")}>
				<Input type="hidden" name="reference" value={data.query} />
				<Label for="reason">Decision reason</Label>
				<Textarea id="reason" name="reason" maxlength={1000} required />
				<Button
					name="decision"
					type="submit"
					value="approve"
					disabled={pending !== ""}
					aria-busy={pending === "decision"}
				>
					{pending === "decision" ? "Recording…" : "Approve request"}
				</Button>
				<Button
					variant="outline"
					name="decision"
					type="submit"
					value="reject"
					disabled={pending !== ""}
					aria-busy={pending === "decision"}
				>
					{pending === "decision" ? "Recording…" : "Reject request"}
				</Button>
			</form>

			<div class="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
				<form
					method="POST"
					action={`?/note&reference=${encodeURIComponent(data.query)}`}
					class="grid gap-2"
					use:enhance={runAction("note")}
				>
					<Input type="hidden" name="reference" value={data.query} />
					<Label for="authority-note">Internal note (not shown to applicant)</Label>
					<Textarea id="authority-note" name="text" maxlength={4000} required />
					<Button
						type="submit"
						variant="outline"
						disabled={pending !== ""}
						aria-busy={pending === "note"}
					>
						{pending === "note" ? "Saving…" : "Save internal note"}
					</Button>
				</form>
				<form
					method="POST"
					action={`?/clarify&reference=${encodeURIComponent(data.query)}`}
					class="grid gap-2"
					use:enhance={runAction("clarify")}
				>
					<Input type="hidden" name="reference" value={data.query} />
					<Label for="authority-clarify">Clarification to applicant</Label>
					<Textarea id="authority-clarify" name="text" maxlength={1000} required />
					<Button
						type="submit"
						variant="outline"
						disabled={pending !== ""}
						aria-busy={pending === "clarify"}
					>
						{pending === "clarify" ? "Sending…" : "Send clarification"}
					</Button>
				</form>
			</div>
		{:else if !form}
			<p>
				Claim an available request in the verification queue before opening it.
			</p>
		{/if}
	</section>
</RoleHomeShell>
