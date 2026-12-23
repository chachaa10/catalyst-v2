<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";

	import AuthAlert from "#lib/auth/auth-alert.svelte";
	import AuthShell from "#lib/auth/auth-shell.svelte";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { focusFirstError } from "#lib/auth/focus-first-error.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();

	let verifying = $state(false);
	let sending = $state(false);
	let codeValue = $state("");

	const isTotp = $derived(data.method === "totp");
	const isRecovery = $derived(data.method === "recovery");
	const codeError = $derived(form?.errors?.code);

	const title = $derived.by(() => {
		if (isRecovery) {
			return "Use a recovery code";
		}

		if (isTotp) {
			return "Authenticator verification";
		}

		return "Email verification";
	});

	const lead = $derived.by(() => {
		if (isRecovery) {
			return "Enter one unused recovery code from your setup.";
		}

		if (isTotp) {
			return "Enter the 6-digit code from your authenticator app.";
		}

		return "Enter the 6-digit code we sent to your email. It expires in 5 minutes.";
	});
</script>

<svelte:head>
	<title>{title} · Catalyst</title>
</svelte:head>

<AuthShell {title} {lead}>
	{#if form?.error}
		<div class="mb-5">
			<AuthAlert>{form.error}</AuthAlert>
		</div>
	{/if}

	{#if form?.sent}
		<div class="mb-5">
			<AuthAlert tone="success">We sent a new code to your email.</AuthAlert>
		</div>
	{/if}

	{#if isRecovery}
		<form
			novalidate
			method="POST"
			action="?/recovery"
			class="flex flex-col gap-4"
			use:enhance={() => {
				verifying = true;
				return async ({ update }) => {
					verifying = false;
					await update();
					codeValue = "";
					focusFirstError();
				};
			}}
		>
			<Field data-invalid={codeError ? true : undefined}>
				<FieldLabel for="recovery-code">Recovery code</FieldLabel>
				<Input
					id="recovery-code"
					name="code"
					autocomplete="off"
					spellcheck={false}
					required
					bind:value={codeValue}
					placeholder="XXXXX-XXXXX"
					aria-invalid={codeError ? true : undefined}
					aria-describedby={codeError ? "code-error" : undefined}
					class="h-10 font-mono text-base uppercase md:text-base"
				/>
				{#if codeError}
					<FieldError id="code-error">{codeError}</FieldError>
				{/if}
			</Field>
			<Button type="submit" disabled={verifying} aria-busy={verifying} class="h-11 w-full text-base">
				{verifying ? "Verifying…" : "Verify recovery code"}
			</Button>
		</form>
		<p class="auth-secondary">
			<a href={resolve(toAppPath("login/mfa?method=totp"))}>Use your authenticator app</a>
		</p>
	{:else if isTotp}
		<form
			novalidate
			method="POST"
			action="?/totp"
			class="flex flex-col gap-4"
			use:enhance={() => {
				verifying = true;
				return async ({ update }) => {
					verifying = false;
					await update();
					codeValue = "";
					focusFirstError();
				};
			}}
		>
			<Field data-invalid={codeError ? true : undefined}>
				<FieldLabel for="totp-code">Authenticator code</FieldLabel>
				<Input
					id="totp-code"
					name="code"
					inputmode="numeric"
					autocomplete="one-time-code"
					maxlength={6}
					required
					bind:value={codeValue}
					placeholder="6-digit code"
					aria-invalid={codeError ? true : undefined}
					aria-describedby={codeError ? "code-error" : undefined}
					class="h-10 text-base md:text-base"
				/>
				{#if codeError}
					<FieldError id="code-error">{codeError}</FieldError>
				{/if}
			</Field>
			<Button type="submit" disabled={verifying} aria-busy={verifying} class="h-11 w-full text-base">
				{verifying ? "Verifying…" : "Verify authenticator code"}
			</Button>
		</form>
		<p class="auth-secondary">
			<a href={resolve(toAppPath("login/mfa?method=recovery"))}>Use a recovery code</a>
		</p>
	{:else}
		<form
			novalidate
			method="POST"
			action="?/otp"
			class="flex flex-col gap-4"
			use:enhance={() => {
				verifying = true;
				return async ({ update }) => {
					verifying = false;
					await update();
					codeValue = "";
					focusFirstError();
				};
			}}
		>
			<Field data-invalid={codeError ? true : undefined}>
				<FieldLabel for="otp-code">Verification code</FieldLabel>
				<Input
					id="otp-code"
					name="code"
					inputmode="numeric"
					autocomplete="one-time-code"
					maxlength={6}
					required
					bind:value={codeValue}
					placeholder="6-digit code"
					aria-invalid={codeError ? true : undefined}
					aria-describedby={codeError ? "code-error" : undefined}
					class="h-10 text-base md:text-base"
				/>
				{#if codeError}
					<FieldError id="code-error">{codeError}</FieldError>
				{/if}
			</Field>
			<Button type="submit" disabled={verifying} aria-busy={verifying} class="h-11 w-full text-base">
				{verifying ? "Verifying…" : "Verify email code"}
			</Button>
		</form>

		<form
			novalidate
			method="POST"
			action="?/sendOtp"
			class="mt-4 flex justify-center"
			use:enhance={() => {
				sending = true;
				return async ({ update }) => {
					sending = false;
					await update();
				};
			}}
		>
			<Button type="submit" variant="outline" disabled={sending} aria-busy={sending} class="min-h-10">
				{sending ? "Sending…" : "Send a new code"}
			</Button>
		</form>
	{/if}

	<p class="auth-secondary">
		<a href={resolve(toAppPath("login"))}>Sign in with a different account</a>
	</p>
</AuthShell>
