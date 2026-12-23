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
	let verifying = $state(false);
	let emailValue = $state(untrack(() => form?.email ?? ""));
	let passwordValue = $state("");
	let enrollmentCode = $state("");
	let submittedValues = $state<Record<string, string>>({});

	const enrollment = $derived(form?.enrollment);
	const enrollmentError = $derived(form?.errors?.code);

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

	{#if enrollment}
		<div class="flex flex-col gap-5">
			<AuthAlert tone="warning">
				Set up an authenticator app before opening the admin workspace. Save the
				recovery codes now. They are only shown during setup.
			</AuthAlert>

			<div class="flex flex-col gap-2">
				<p class="text-sm font-medium">Manual setup key</p>
				<code
					class="block overflow-x-auto rounded-md border border-border bg-muted px-3 py-2 font-mono text-sm tracking-wider"
				>
					{enrollment.manualKey}
				</code>
				<p class="text-sm text-muted-foreground">
					Enter this key in your authenticator app for Catalyst OJT. Keep the
					account name shown in the app so you can find it later.
				</p>
			</div>

			<div class="flex flex-col gap-2">
				<p class="text-sm font-medium">Recovery codes</p>
				<ul
					class="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted p-3 font-mono text-sm"
				>
					{#each enrollment.backupCodes as code (code)}
						<li>{code}</li>
					{/each}
				</ul>
				<p class="text-sm text-muted-foreground">
					Each recovery code works once if you cannot use your authenticator app.
				</p>
			</div>

			<form
				novalidate
				method="POST"
				action="?/completeEnrollment"
				class="flex flex-col gap-4"
				use:enhance={() => {
					verifying = true;

					return async ({ update }) => {
						verifying = false;
						await update();
						enrollmentCode = "";
						await tick();
						focusFirstError();
					};
				}}
			>
				<Field data-invalid={enrollmentError ? true : undefined}>
					<FieldLabel for="enrollment-code">Authenticator code</FieldLabel>
					<Input
						id="enrollment-code"
						name="code"
						inputmode="numeric"
						autocomplete="one-time-code"
						maxlength={6}
						required
						bind:value={enrollmentCode}
						placeholder="6-digit code"
						aria-invalid={enrollmentError ? true : undefined}
						aria-describedby={enrollmentError ? "enrollment-code-error" : undefined}
						class="h-10 text-base md:text-base"
					/>
					{#if enrollmentError}
						<FieldError id="enrollment-code-error">{enrollmentError}</FieldError>
					{/if}
				</Field>

				<Button
					type="submit"
					disabled={verifying}
					aria-busy={verifying}
					class="h-11 w-full text-base"
				>
					{verifying ? "Verifying…" : "Verify and finish setup"}
				</Button>
			</form>

			<a
				href={resolve(toAppPath("login"))}
				class="text-center text-sm font-medium text-state-info-ink underline-offset-4 hover:underline"
			>
				Use a different account
			</a>
		</div>
	{:else}
		<form
			novalidate
			method="POST"
			action="?/signIn"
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
	{/if}
</AuthShell>
