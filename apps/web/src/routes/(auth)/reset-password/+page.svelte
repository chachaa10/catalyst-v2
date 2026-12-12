<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";

	import AuthShell from "#lib/auth/auth-shell.svelte";
	import PasswordRequirements from "#lib/auth/password-requirements.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let submitting = $state(false);
	let passwordValue = $state("");
	let showPassword = $state(false);
	let showConfirmPassword = $state(false);
</script>

<svelte:head>
	<title>Reset password · Catalyst</title>
	<meta
		name="description"
		content="Choose a new password for your Catalyst account."
	/>
</svelte:head>

<AuthShell
	title="Set a new password"
	lead="Choose a strong password you do not use anywhere else. You will sign in with it right after this step."
>
	{#if form?.done}
		<p
			class="rounded-md border border-state-success-ink/40 bg-state-success-soft px-3 py-2 text-sm leading-5 text-state-success-ink"
			role="status"
		>
			Password updated. You can now sign in with the new password.
		</p>

		<a
			href="/login?reset=1"
			class="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
		>
			Continue to sign in
		</a>
	{:else if !data.token}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm leading-5 text-state-danger-ink"
			role="alert"
		>
			This reset link is invalid or expired. Request a new link to continue.
		</p>

		<a
			href="/forgot-password"
			class="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
		>
			Request a new link
		</a>
	{:else}
		{#if form?.error}
			<p
				class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm leading-5 text-state-danger-ink"
				role="alert"
			>
				{form.error}
			</p>
		{/if}

		<form
			method="POST"
			class="mt-6 flex flex-col gap-4"
			use:enhance={() => {
				submitting = true;

				return async ({ update }) => {
					submitting = false;
					await update();
				};
			}}
		>
			<input type="hidden" name="token" value={data.token} />

			<Field data-invalid={form?.errors?.password ? true : undefined}>
				<FieldLabel for="password">New password</FieldLabel>
				<div class="relative">
					<Input
						id="password"
						name="password"
						type={showPassword ? "text" : "password"}
						required
						bind:value={passwordValue}
						autocomplete="new-password"
						placeholder="Create a strong password"
						minlength={8}
						maxlength={128}
						class="min-h-11 pr-16"
					/>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						class="absolute top-1/2 right-1 -translate-y-1/2"
						aria-label={showPassword ? "Hide new password" : "Show new password"}
						onclick={() => (showPassword = !showPassword)}
					>
						{showPassword ? "Hide" : "Show"}
					</Button>
				</div>
				<PasswordRequirements value={passwordValue} />
				{#if form?.errors?.password}
					<FieldError>{form.errors.password}</FieldError>
				{:else if passwordValue.length > 0 && passwordValue.length < 8}
					<FieldError>Use at least 8 characters with one number and one symbol.</FieldError>
				{/if}
			</Field>

			<Field data-invalid={form?.errors?.confirmPassword ? true : undefined}>
				<FieldLabel for="confirmPassword">Repeat new password</FieldLabel>
				<div class="relative">
					<Input
						id="confirmPassword"
						name="confirmPassword"
						type={showConfirmPassword ? "text" : "password"}
						required
						autocomplete="new-password"
						placeholder="Repeat the new password"
						class="min-h-11 pr-16"
					/>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						class="absolute top-1/2 right-1 -translate-y-1/2"
						aria-label={showConfirmPassword
							? "Hide repeated password"
							: "Show repeated password"}
						onclick={() => (showConfirmPassword = !showConfirmPassword)}
					>
						{showConfirmPassword ? "Hide" : "Show"}
					</Button>
				</div>
				{#if form?.errors?.confirmPassword}
					<FieldError>{form.errors.confirmPassword}</FieldError>
				{/if}
			</Field>

			<Button
				type="submit"
				disabled={submitting}
				aria-busy={submitting}
				class="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-70"
			>
				{submitting ? "Updating password…" : "Update password"}
			</Button>
		</form>
	{/if}
</AuthShell>
