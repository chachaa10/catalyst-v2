<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";

	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatDate, formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
</script>

<svelte:head>
	<title>Invite staff · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader title="Invite staff" description="Create an invitation for a new adviser, company manager, or admin.">
		<Button>
			{#snippet render({ props })}
				<a
					{...props}
					href="/admin/staff"
					class="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
				>
					Back to staff accounts
				</a>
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
			<Field name="name">
				<FieldLabel>Name</FieldLabel>
				<Input name="name" required autocomplete="off" placeholder="Full name" />
			</Field>

			<Field name="email">
				<FieldLabel>Email</FieldLabel>
				<Input name="email" type="email" required autocomplete="off" placeholder="name@example.com" />
			</Field>

			<Field name="role">
				<FieldLabel>Role</FieldLabel>
				<Select name="role" items={data.roles} required>
					<SelectTrigger aria-label="Role">
						<SelectValue placeholder="Choose a role" />
					</SelectTrigger>
					<SelectContent>
						{#each data.roles as role (role.value)}
							<SelectItem value={role.value}>{role.label}</SelectItem>
						{/each}
					</SelectContent>
				</Select>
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
