<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatDate, formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedRole = $state("");
</script>

<svelte:head>
	<title>Invite staff · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader title="Invite staff" description="Create an invitation for a new adviser, company manager, or admin.">
		<Button href="/admin/staff" class="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted">Back to staff accounts</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	{#if form?.invitation}
		<section class="rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5" aria-live="polite">
			<h2 class="text-base font-semibold">Invitation created</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Copy the invitation token and send it to {form.invitation.name} ({form.invitation.email}) as a
				{formatStatus(form.invitation.role)}. The token expires on {formatDate(form.invitation.expiresAt)}.
			</p>
			<p class="mt-3 overflow-x-auto rounded-md border border-border bg-muted px-3 py-2 font-mono text-sm break-all">
				{form.invitation.token}
			</p>
		</section>
	{/if}

	<section class="rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5">
		<form method="POST" class="flex flex-col gap-4" use:enhance>
			<Field>
				<FieldLabel for="name">Name</FieldLabel>
				<Input id="name" name="name" required autocomplete="off" placeholder="Full name" />
			</Field>

			<Field>
				<FieldLabel for="email">Email</FieldLabel>
				<Input id="email" name="email" type="email" required autocomplete="off" placeholder="name@example.com" />
			</Field>

			<Field>
				<FieldLabel for="role">Role</FieldLabel>
				<Select.Root type="single" name="role" required bind:value={selectedRole}>
					<Select.Trigger id="role" aria-label="Role">
						<Select.Value placeholder="Choose a role" />
					</Select.Trigger>
					<Select.Content>
						{#each data.roles as role (role.value)}
							<Select.Item value={role.value}>{role.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</Field>

			<div>
				<Button
					type="submit"
					class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
				>
					Create invitation
				</Button>
			</div>
		</form>
	</section>
</div>
