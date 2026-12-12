<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";

	import AuthShell from "#lib/auth/auth-shell.svelte";

	import type { ActionData } from "./$types";

	interface Props {
		form: ActionData;
	}

	let { form }: Props = $props();

	let submitting = $state(false);
</script>

<svelte:head>
	<title>Forgot password · Catalyst</title>
	<meta
		name="description"
		content="Request a password reset link for your Catalyst account."
	/>
</svelte:head>

<AuthShell
	title="Forgot your password?"
	lead="Enter the email address you use for Catalyst. If an account exists for that address, a reset link will arrive by email."
>
	{#if form?.sent}
		<p
			class="rounded-md border border-state-success-ink/40 bg-state-success-soft px-3 py-2 text-sm leading-5 text-state-success-ink"
			role="status"
		>
			If an account exists for {form.email}, a password reset link is on its
			way. Open the link in that email to choose a new password.
		</p>

		<p class="mt-6 text-sm leading-6 text-muted-foreground">
			The link expires after a short time. If no email arrives, check the
			address and try again.
		</p>

		<a
			href="/login"
			class="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
		>
			Return to sign in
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
			<Field data-invalid={form?.errors?.email ? true : undefined}>
				<FieldLabel for="email">Email</FieldLabel>
				<Input
					id="email"
					name="email"
					type="email"
					autocomplete="username"
					spellcheck={false}
					required
					value={form?.email ?? ""}
					placeholder="you@example.com"
					class="min-h-11"
				/>
				{#if form?.error}
					<FieldError>
						{!form?.email
							? "Enter your email address."
							: "Enter a valid email address."}
					</FieldError>
				{/if}
				{#if form?.errors?.email}
					<FieldError>{form.errors.email}</FieldError>
				{/if}
			</Field>

			<Button
				type="submit"
				disabled={submitting}
				aria-busy={submitting}
				class="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-70"
			>
				{submitting ? "Sending link…" : "Send reset link"}
			</Button>
		</form>

		<p class="mt-6 text-sm leading-6 text-muted-foreground">
			Remembered it?
			<a href="/login" class="font-medium text-primary underline-offset-4 hover:underline">
				Sign in
			</a>
		</p>
	{/if}
</AuthShell>
