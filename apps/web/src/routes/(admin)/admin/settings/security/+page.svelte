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

	let showCurrentPassword = $state(false);
	let showNewPassword = $state(false);
	let showConfirmPassword = $state(false);
</script>

<svelte:head>
	<title>Security · Admin · Catalyst</title>
</svelte:head>

<div class="flex max-w-3xl flex-col gap-6">
	<PageHeader title="Security" description="Change the password for the signed-in admin account." />

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm leading-5 text-state-danger-ink"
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
			<Field>
				<FieldLabel for="currentPassword">Current password</FieldLabel>
				<div class="relative">
					<Input
						id="currentPassword"
						name="currentPassword"
						type={showCurrentPassword ? "text" : "password"}
						required
						autocomplete="current-password"
						placeholder="Current password"
						class="pr-16"
					/>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						class="absolute top-1/2 right-1 -translate-y-1/2"
						aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
						onclick={() => (showCurrentPassword = !showCurrentPassword)}
					>
						{showCurrentPassword ? "Hide" : "Show"}
					</Button>
				</div>
			</Field>

			<Field>
				<FieldLabel for="newPassword">New password</FieldLabel>
				<div class="relative">
					<Input
						id="newPassword"
						name="newPassword"
						type={showNewPassword ? "text" : "password"}
						required
						autocomplete="new-password"
						placeholder="New password"
						class="pr-16"
					/>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						class="absolute top-1/2 right-1 -translate-y-1/2"
						aria-label={showNewPassword ? "Hide new password" : "Show new password"}
						onclick={() => (showNewPassword = !showNewPassword)}
					>
						{showNewPassword ? "Hide" : "Show"}
					</Button>
				</div>
			</Field>

			<Field>
				<FieldLabel for="confirmPassword">Confirm new password</FieldLabel>
				<div class="relative">
					<Input
						id="confirmPassword"
						name="confirmPassword"
						type={showConfirmPassword ? "text" : "password"}
						required
						autocomplete="new-password"
						placeholder="Confirm new password"
						class="pr-16"
					/>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						class="absolute top-1/2 right-1 -translate-y-1/2"
						aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
						onclick={() => (showConfirmPassword = !showConfirmPassword)}
					>
						{showConfirmPassword ? "Hide" : "Show"}
					</Button>
				</div>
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
