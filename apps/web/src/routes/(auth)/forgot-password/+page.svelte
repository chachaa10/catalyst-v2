<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { tick, untrack } from "svelte";

	import AuthAlert from "#lib/auth/auth-alert.svelte";
	import AuthShell from "#lib/auth/auth-shell.svelte";
	import { focusFirstError } from "#lib/auth/focus-first-error.ts";

	import type { ActionData } from "./$types";

	interface Props {
		form: ActionData;
	}

	let { form }: Props = $props();

	let submitting = $state(false);
	let emailValue = $state(untrack(() => form?.email ?? ""));
	let submittedValues = $state<Record<string, string>>({});

	const currentValues: Record<string, string> = $derived({ email: emailValue });

	const errors = $derived.by(() => {
		const serverErrors = form?.errors;

		if (!serverErrors) {
			return;
		}

		return Object.fromEntries(
			Object.entries(serverErrors).filter(([field]) => {
				const submitted = submittedValues[field];

				return submitted === undefined || submitted === currentValues[field];
			})
		);
	});

	const sent = $derived(Boolean(form?.sent));
	const title = $derived(sent ? "Check your email" : "Forgot password");

	const lead = $derived(
		sent
			? "Open the link in that email to choose a new password. It expires after a short time."
			: "Enter the email linked to your account and we will send you a password reset link."
	);
</script>

<svelte:head>
	<title>Forgot password · Catalyst</title>
	<meta
		name="description"
		content="Request a password reset link for your Catalyst account."
	/>
</svelte:head>

<AuthShell {title} {lead} backHref={sent ? undefined : "/login"}>
	{#if sent}
		<div class="flex flex-col gap-5">
			<AuthAlert tone="success">
				If an account exists for {form?.email}, a password reset link is on its
				way.
			</AuthAlert>

			<p class="text-sm leading-6 text-muted-foreground">
				If no email arrives, check the address and try again.
			</p>

			<Button href="/login" class="h-11 w-full text-base">
				Return to sign in
			</Button>
		</div>
	{:else}
		{#if form?.error}
			<div class="mb-4">
				<AuthAlert>{form.error}</AuthAlert>
			</div>
		{/if}

		<form
			novalidate
			method="POST"
			class="flex flex-col gap-4"
			use:enhance={() => {
				submittedValues = { ...currentValues };
				submitting = true;

				return async ({ update }) => {
					submitting = false;
					await update();
					await tick();
					focusFirstError();
				};
			}}
		>
			<Field data-invalid={errors?.["email"] ? true : undefined}>
				<FieldLabel for="email">Email</FieldLabel>
				<Input
					id="email"
					name="email"
					type="email"
					autocomplete="username"
					spellcheck={false}
					required
					bind:value={emailValue}
					placeholder="you@example.com"
					aria-invalid={errors?.["email"] ? true : undefined}
					aria-describedby={errors?.["email"] ? "email-error" : undefined}
					class="h-10 text-base md:text-base"
				/>
				{#if errors?.["email"]}
					<FieldError id="email-error">{errors["email"]}</FieldError>
				{/if}
			</Field>

			<Button
				type="submit"
				disabled={submitting}
				aria-busy={submitting}
				class="h-11 w-full text-base"
			>
				{submitting ? "Sending link…" : "Send reset link"}
			</Button>
		</form>
	{/if}
</AuthShell>
