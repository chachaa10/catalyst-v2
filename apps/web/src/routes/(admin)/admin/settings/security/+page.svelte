<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/svelte/password-input";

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
	<title>Security · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader title="Security" description="Change the password for the signed-in admin account." />

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<section class="rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5" aria-labelledby="account-title">
		<h2 id="account-title" class="text-base font-semibold">Signed-in account</h2>
		<div class="mt-3 flex flex-col gap-2 text-sm">
			<p>
				<span class="font-medium">Name:</span>
				{data.user.name}
			</p>
			<p>
				<span class="font-medium">Email:</span>
				{data.user.email}
			</p>
			<p class="flex flex-wrap items-center gap-2">
				<span class="font-medium">Role:</span>
				<StatusBadge label={formatStatus(data.role)} tone="neutral" />
			</p>
		</div>
	</section>

	<section class="rounded-xl border border-border bg-card px-4 py-4 sm:px-5 sm:py-5" aria-labelledby="password-title">
		<h2 id="password-title" class="text-base font-semibold">Change password</h2>

		<form method="POST" class="mt-4 flex flex-col gap-4" use:enhance>
			<Field name="currentPassword">
				<FieldLabel>Current password</FieldLabel>
				<PasswordInput name="currentPassword" required>
					<PasswordInputControl autocomplete="current-password" placeholder="Current password" />
					<PasswordInputToggle aria-label="Show current password">Show</PasswordInputToggle>
				</PasswordInput>
			</Field>

			<Field name="newPassword">
				<FieldLabel>New password</FieldLabel>
				<PasswordInput name="newPassword" required>
					<PasswordInputControl autocomplete="new-password" placeholder="New password" />
					<PasswordInputToggle aria-label="Show new password">Show</PasswordInputToggle>
				</PasswordInput>
			</Field>

			<Field name="confirmPassword">
				<FieldLabel>Confirm new password</FieldLabel>
				<PasswordInput name="confirmPassword" required>
					<PasswordInputControl autocomplete="new-password" placeholder="Confirm new password" />
					<PasswordInputToggle aria-label="Show confirm password">Show</PasswordInputToggle>
				</PasswordInput>
			</Field>

			<div>
				<Button
					type="submit"
					class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
				>
					Change password
				</Button>
			</div>
		</form>
	</section>
</div>
