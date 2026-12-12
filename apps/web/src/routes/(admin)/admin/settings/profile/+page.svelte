<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";

	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
</script>

<svelte:head>
	<title>Profile · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader title="Profile" description="Your display name, email, and role. The email stays read-only." />

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<section class="rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5" aria-labelledby="profile-details-title">
		<h2 id="profile-details-title" class="text-base font-semibold">Account details</h2>

		<form method="POST" class="mt-4 flex flex-col gap-4" use:enhance>
			<Field>
				<FieldLabel for="name">Display name</FieldLabel>
				<Input id="name" name="name" value={data.user.name} required autocomplete="name" placeholder="Display name" />
			</Field>

			<div class="flex flex-col gap-1">
				<p class="text-sm font-medium">Email</p>
				<p class="rounded-md border border-border bg-muted px-3 py-2 text-sm">{data.user.email}</p>
				<p class="text-xs text-muted-foreground">The email is the signed-in admin email. It stays read-only.</p>
			</div>

			<div class="flex flex-col gap-1">
				<p class="text-sm font-medium">Role</p>
				<div><StatusBadge label={formatStatus(data.role)} tone="neutral" /></div>
			</div>

			<div>
				<Button
					type="submit"
					class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
				>
					Save name
				</Button>
			</div>
		</form>
	</section>
</div>
