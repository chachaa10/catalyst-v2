<script lang="ts">
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import { enhance } from "$app/forms";

	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	const review = $derived(data.review);

	const labels = {
		address: "Registered address",
		authority: "Representative authority",
		email: "Account email",
		fullName: "Representative name",
		jobTitle: "Job title",
		registeredName: "Legal name",
	} as const;

	let pending = $state(false);
</script>

<svelte:head>
	<title>Review company request · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
	<section class="grid min-w-0 gap-4 wrap-anywhere">
		<h2 class="text-xl font-semibold">Review company request</h2>
		{#if form}
			<p role="status">{form.message}</p>
		{/if}
		{#if review}
			<h3 class="font-semibold">{review.company}</h3>
			<p>Requested by {review.applicant}</p>
			<p>
				{labels[review.field]}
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
			<form
				method="POST"
				class="grid gap-3"
				use:enhance={() => {
					pending = true;
					return async ({ update }) => {
						pending = false;
						await update();
					};
				}}
			>
				<Input type="hidden" name="reference" value={data.query} />
				<Label for="reason">Decision reason</Label>
				<Textarea id="reason" name="reason" maxlength={1000} required />
				<Button
					name="decision"
					type="submit"
					value="approve"
					disabled={pending}
					aria-busy={pending}
				>
					{pending ? "Recording…" : "Approve request"}
				</Button>
				<Button
					variant="outline"
					name="decision"
					type="submit"
					value="reject"
					disabled={pending}
					aria-busy={pending}
				>
					{pending ? "Recording…" : "Reject request"}
				</Button>
			</form>
		{:else if !form}
			<p>
				Claim an available request in the verification queue before opening it.
			</p>
		{/if}
	</section>
</RoleHomeShell>
