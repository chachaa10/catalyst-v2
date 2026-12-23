<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { tick, untrack } from "svelte";

	import AuthAlert from "#lib/auth/auth-alert.svelte";
	import AuthShell from "#lib/auth/auth-shell.svelte";
	import { focusFirstError } from "#lib/auth/focus-first-error.ts";
	import PasswordField from "#lib/auth/password-field.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let submitting = $state(false);
	let emailValue = $state(untrack(() => form?.email ?? ""));
	let passwordValue = $state("");
	let submittedValues = $state<Record<string, string>>({});

	const currentValues: Record<string, string> = $derived({ email: emailValue, password: passwordValue });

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
</script>

<svelte:head>
	<title>Sign in · Catalyst</title>
	<meta
		name="description"
		content="Sign in to the Catalyst Internship Portal at La Concepcion College."
	/>
</svelte:head>

<AuthShell title="Sign in" lead="Use the email linked to your Catalyst account.">
	{#if data.verify || data.reset || form?.error}
		<div class="mb-5 flex flex-col gap-3">
			{#if data.verify}
				<AuthAlert tone="warning">Verify your email, then sign in again.</AuthAlert>
			{/if}

			{#if data.reset}
				<AuthAlert tone="success">
					Password updated. Sign in with your new password.
				</AuthAlert>
			{/if}

			{#if form?.error}
				<AuthAlert>{form.error}</AuthAlert>
			{/if}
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
				passwordValue = "";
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

		<PasswordField
			id="password"
			name="password"
			label="Password"
			autocomplete="current-password"
			placeholder="Your password"
			error={errors?.["password"]}
			bind:value={passwordValue}
		>
			{#snippet labelAction()}
				<a
					href={resolve(toAppPath("forgot-password"))}
					class="inline-flex min-h-9 items-center text-sm font-medium text-state-info-ink underline-offset-4 hover:underline"
				>
					Forgot password?
				</a>
			{/snippet}
		</PasswordField>

		<Button
			type="submit"
			disabled={submitting}
			aria-busy={submitting}
			class="h-11 w-full text-base"
		>
			{submitting ? "Signing in…" : "Sign in"}
			{#if !submitting}
				<HugeiconsIcon icon={ArrowRight01Icon} class="size-5" aria-hidden="true" />
			{/if}
		</Button>
	</form>

	<p class="auth-secondary">
		New Company Representative?
		<a href={resolve(toAppPath("sign-up/company-representative"))}>
			Create an account
		</a>
	</p>
</AuthShell>
