<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldError, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";
	import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/svelte/password-input";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
</script>

<svelte:head>
	<title>Sign in · Catalyst</title>
</svelte:head>

<main class="grid min-h-screen place-items-center bg-background px-4 py-10 text-foreground">
	<section class="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
		<div class="flex items-center gap-3">
			<span
				class="grid size-10 shrink-0 place-items-center rounded-lg bg-primary font-semibold text-primary-foreground"
				aria-hidden="true">C</span
			>
			<div>
				<h1 class="text-xl font-semibold">Catalyst</h1>
				<p class="text-sm text-muted-foreground">Internship and OJT portal · La Concepcion College</p>
			</div>
		</div>

		{#if data.verify}
			<p
				class="mt-5 rounded-md border border-state-warning-ink/40 bg-state-warning-soft px-3 py-2 text-sm text-state-warning-ink"
				role="status"
			>
				Verify your email, then sign in again.
			</p>
		{/if}

		{#if form?.error}
			<p
				class="mt-5 rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
				role="alert"
			>
				{form.error}
			</p>
		{/if}

		<form method="POST" class="mt-6 flex flex-col gap-4" use:enhance>
			<Field name="email" invalid={form?.error ? true : false}>
				<FieldLabel>Email</FieldLabel>
				<Input
					type="email"
					autocomplete="username"
					required
					value={form?.email ?? ""}
					placeholder="you@example.com"
				/>
				<FieldError match="valueMissing">Enter your email address.</FieldError>
				<FieldError match="typeMismatch">Enter a valid email address.</FieldError>
			</Field>

			<Field name="password">
				<FieldLabel>Password</FieldLabel>
				<PasswordInput name="password" required>
					<PasswordInputControl autocomplete="current-password" placeholder="Your password" />
					<PasswordInputToggle aria-label="Show password">Show</PasswordInputToggle>
				</PasswordInput>
				<FieldError match="valueMissing">Enter your password.</FieldError>
			</Field>

			<Button
				type="submit"
				class="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
			>
				Sign in
			</Button>
		</form>

		<p class="mt-6 text-xs leading-5 text-muted-foreground">
			By signing in you accept the
			<a class="underline underline-offset-4" href="/terms-and-conditions">Terms and Conditions</a>
			and acknowledge the
			<a class="underline underline-offset-4" href="/privacy">Data Privacy Notice</a>.
		</p>
	</section>
</main>
