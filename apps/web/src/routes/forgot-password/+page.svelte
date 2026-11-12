<script lang="ts">
	import { createForm } from '@tanstack/svelte-form';
	import { onMount } from 'svelte';
	import { z } from 'zod';
	import AuthShell from '../../components/auth-shell.svelte';
	import { authClient } from '../../lib/auth-client';

	let mounted = $state(false);
	let serverError = $state<string | null>(null);
	let sent = $state(false);

	onMount(() => {
		mounted = true;
	});

	const validationSchema = z.object({
		email: z.email('Enter a valid email.')
	});

	const form = createForm(() => ({
		defaultValues: { email: '' },
		onSubmit: async ({ value }) => {
			serverError = null;

			try {
				const { error } = await authClient.requestPasswordReset({
					email: value.email,
					redirectTo: '/reset-password'
				});

				if (error) {
					serverError = 'The password reset service is unavailable. Try again.';
					return;
				}

				sent = true;
			} catch {
				serverError = 'The password reset service is unavailable. Try again.';
			}
		},
		validators: {
			onSubmit: validationSchema
		}
	}));

	type SubmitState = Pick<typeof form.state, 'canSubmit' | 'isSubmitting'>;

	const labelClass = 'mb-2 block text-sm font-semibold text-lcc-ink';
	const inputClass =
		'h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none transition placeholder:text-lcc-stone/55 focus:border-lcc-cobalt focus:ring-4 focus:ring-lcc-cobalt-soft/70';
	const helperClass = 'mt-2 text-xs leading-5 text-lcc-stone';
	const errorClass = 'mt-2 text-sm leading-5 text-lcc-error';
	const buttonClass =
		'inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white transition hover:bg-lcc-cobalt-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt disabled:cursor-not-allowed disabled:opacity-50';
	const linkClass =
		'font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 transition hover:decoration-lcc-cobalt';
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
	lead="Enter the email for your account. We send a reset link if the account exists."
>
	{#if sent}
		<div
			class="rounded-xl border border-lcc-success/25 bg-lcc-success/5 px-4 py-3 text-sm leading-5 text-lcc-ink"
			role="status"
		>
			Check your inbox. If the account exists, a reset link is on the way.
		</div>
		<a href="/login" class={`mt-6 inline-flex ${linkClass}`}>Back to sign in</a>
	{:else}
		<form
			method="post"
			class="space-y-5"
			onsubmit={(event) => {
				event.preventDefault();
				event.stopPropagation();
				form.handleSubmit();
			}}
		>
			<fieldset class="space-y-5" disabled={!mounted}>
				{#if serverError}
					<div
						class="flex gap-3 rounded-xl border border-lcc-error/25 bg-lcc-error/5 px-4 py-3 text-sm leading-5 text-lcc-error"
						role="alert"
						aria-live="polite"
					>
						<svg class="mt-0.5 size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
							<circle cx="12" cy="12" r="9" />
							<path d="M12 8v4.5M12 16h.01" stroke-linecap="round" />
						</svg>
						<p>{serverError}</p>
					</div>
				{/if}

				<form.Field name="email">
					{#snippet children(field)}
						<div>
							<label for="email" class={labelClass}>Email</label>
							<input
								id="email"
								name="email"
								type="email"
								class={inputClass}
								autocomplete="email"
								placeholder="you@school.edu.ph"
								value={field.state.value}
								onblur={field.handleBlur}
								oninput={(event) => field.handleChange(event.currentTarget.value)}
							/>
							<p class={helperClass}>Use the email on your account.</p>
							{#if field.state.meta.isTouched && field.state.meta.errors.length > 0}
								<p class={errorClass} role="alert">{field.state.meta.errors[0]?.message}</p>
							{/if}
						</div>
					{/snippet}
				</form.Field>

				<form.Subscribe selector={(state: typeof form.state): SubmitState => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}>
					{#snippet children(state: SubmitState)}
						<button type="submit" class={buttonClass} disabled={!mounted || !state.canSubmit || state.isSubmitting}>
							{state.isSubmitting ? 'Sending...' : 'Send reset link'}
						</button>
					{/snippet}
				</form.Subscribe>
			</fieldset>
		</form>

		<div class="mt-8 border-t border-lcc-line pt-6">
			<p class="text-sm text-lcc-stone">
				Remember your password?
				<a href="/login" class={linkClass}>Sign in</a>
			</p>
		</div>
	{/if}
</AuthShell>
