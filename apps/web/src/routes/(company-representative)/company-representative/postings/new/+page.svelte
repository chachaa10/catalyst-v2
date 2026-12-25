<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

	import {
		Alert,
		AlertDescription,
		AlertTitle,
	} from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import PostingFields from "#lib/features/company/postings/posting-fields.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import { settle } from "#lib/settle.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let pending = $state(false);
	let actionError = $state("");
</script>

<svelte:head>
	<title>New posting · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl leading-8 font-semibold">New internship posting</h1>
				<p class="text-sm text-muted-foreground">
					Save a private draft, then publish directly when the company is eligible.
				</p>
			</div>
			<Button href={resolve("company-representative/postings")} variant="outline">
				All postings
			</Button>
		</div>

		{#if form?.ok && form.message}
			<Alert>
				<AlertTitle>Draft saved</AlertTitle>
				<AlertDescription>
					<p>{form.message}</p>
					{#if typeof form.postingId === "string"}
						<Button
							href={resolve("/(company-representative)/company-representative/postings/[posting]", {
								posting: form.postingId,
							})}
							variant="outline"
						>
							Open posting
						</Button>
					{/if}
				</AlertDescription>
			</Alert>
		{:else if (form && "error" in form && form.error) || actionError}
			<Alert variant="destructive">
				<AlertTitle>Posting not created</AlertTitle>
				<AlertDescription>
					<p>{(form && "error" in form ? form.error : "") || actionError}</p>
					{#if form && "fieldErrors" in form && form.fieldErrors}
						<ul class="mt-2 list-disc pl-5">
							{#each Object.entries(form.fieldErrors) as [field, text] (field)}
								<li>{text}</li>
							{/each}
						</ul>
					{/if}
				</AlertDescription>
			</Alert>
		{/if}

		<Card>
			<CardHeader>
				<h2 class="text-lg leading-6 font-semibold">Posting details</h2>
			</CardHeader>
			<CardContent>
				<form
					class="grid gap-4"
					method="POST"
					use:enhance={() => {
						pending = true;
						actionError = "";

						return async ({ update }) => {
							const outcome = await settle(() => update({ reset: false }));
							pending = false;

							if (!outcome.ok) {
								actionError = "Could not save the draft. Try again.";
							}
						};
					}}
				>
					<PostingFields programs={data.programs} values={data.values} />
					<div class="flex flex-wrap gap-2">
						<Button type="submit" disabled={pending} aria-busy={pending}>
							{pending ? "Saving draft…" : "Save draft"}
						</Button>
						<Button href={resolve("company-representative/postings")} variant="outline">
							Cancel
						</Button>
					</div>
				</form>
			</CardContent>
		</Card>
	</div>
</RoleHomeShell>
