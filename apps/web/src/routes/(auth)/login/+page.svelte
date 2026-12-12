<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";

	import AuthShell from "#lib/auth/auth-shell.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let submitting = $state(false);
	let showPassword = $state(false);
</script>

<svelte:head>
	<title>Sign in · Catalyst</title>
	<meta
		name="description"
		content="Sign in to the Catalyst Internship Portal at La Concepcion College."
	/>
</svelte:head>

<AuthShell title="Sign in" lead="Use your school email address and password to continue to your Catalyst workspace.">
	{#if data.verify}
		<p
			class="rounded-md border border-state-warning-ink/40 bg-state-warning-soft px-3 py-2 text-sm leading-5 text-state-warning-ink"
			role="status"
		>
			Verify your email, then sign in again.
		</p>
	{/if}

	{#if data.reset}
		<p
			class="mt-4 rounded-md border border-state-success-ink/40 bg-state-success-soft px-3 py-2 text-sm leading-5 text-state-success-ink"
			role="status"
		>
			Password updated. Sign in with your new password.
		</p>
	{/if}

	{#if form?.error}
		<p
			class="mt-4 rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm leading-5 text-state-danger-ink"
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
		<Field data-invalid={form?.error ? true : undefined}>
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
					{form?.email ? "Enter a valid email address." : "Enter your email address."}
				</FieldError>
			{/if}
		</Field>

		<Field>
			<div class="flex items-center justify-between gap-4">
				<FieldLabel for="password">Password</FieldLabel>
				<a
					href="/forgot-password"
					class="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
				>
					Forgot password?
				</a>
			</div>
			<div class="relative">
				<Input
					id="password"
					name="password"
					type={showPassword ? "text" : "password"}
					autocomplete="current-password"
					required
					placeholder="Your password"
					class="min-h-11 pr-16"
				/>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					class="absolute top-1/2 right-1 -translate-y-1/2"
					aria-label={showPassword ? "Hide password" : "Show password"}
					onclick={() => (showPassword = !showPassword)}
				>
					{showPassword ? "Hide" : "Show"}
				</Button>
			</div>
			{#if form?.error}
				<FieldError>Enter your password.</FieldError>
			{/if}
		</Field>

		<Button
			type="submit"
			disabled={submitting}
			aria-busy={submitting}
			class="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-70"
		>
			{submitting ? "Signing in…" : "Sign in"}
		</Button>
	</form>

	<Separator class="my-6" />

	<p class="text-sm leading-6 text-muted-foreground">
		Employer from a partner company?
		<a
			href="/sign-up/employer"
			class="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
		>
			Create a company account
		</a>
	</p>

	<p class="mt-4 text-xs leading-5 text-muted-foreground">
		By signing in you accept the
		<a class="underline underline-offset-4" href="/terms-and-conditions"
			>Terms and Conditions</a
		>
		and acknowledge the
		<a class="underline underline-offset-4" href="/privacy">Data Privacy Notice</a>.
	</p>
</AuthShell>
