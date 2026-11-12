<script lang="ts">
	import { page } from '$app/state';
	import { createForm } from '@tanstack/svelte-form';
	import { onMount } from 'svelte';
	import { z } from 'zod';
	import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, PASSWORD_POLICY_MESSAGE } from '@catalyst-v2/auth/password-policy';
	import AuthShell from '../../components/auth-shell.svelte';
	import PasswordPolicy from '#lib/ui/password-policy.svelte';
	import { authClient } from '../../lib/auth-client';

	const token = $derived(page.url.searchParams.get('token'));

	let mounted = $state(false);
	let serverError = $state<string | null>(null);
	let done = $state(false);

	onMount(() => {
		mounted = true;
	});

	const validationSchema = z
		.object({
			confirmPassword: z.string().min(1, 'Enter the password again.'),
			password: z
				.string()
				.min(PASSWORD_MIN_LENGTH, PASSWORD_POLICY_MESSAGE)
				.max(PASSWORD_MAX_LENGTH, 'Use 128 characters or fewer.')
				.regex(/[0-9]/u, PASSWORD_POLICY_MESSAGE)
				.regex(/[^A-Za-z0-9\s]/u, PASSWORD_POLICY_MESSAGE)
		})
		.refine((value) => value.password === value.confirmPassword, {
			message: 'The passwords do not match.',
			path: ['confirmPassword']
		});

	const form = createForm(() => ({
		defaultValues: { confirmPassword: '', password: '' },
		onSubmit: async ({ value }) => {
			serverError = null;

			if (!token) {
				return;
			}

			try {
				const { error } = await authClient.resetPassword({
					newPassword: value.password,
					token
				});

				if (error) {
					serverError = 'This reset link is invalid or expired. Request a new link.';
					return;
				}

				done = true;
			} catch {
				serverError = 'The password service is unavailable. Try again.';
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
	const errorClass = 'mt-2 text-sm leading-5 text-lcc-error';
	const buttonClass =
		'inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white transition hover:bg-lcc-cobalt-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt disabled:cursor-not-allowed disabled:opacity-50';
	const linkClass =
		'font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 transition hover:decoration-lcc-cobalt';
</script>

<svelte:head>
	<title>Reset password · Catalyst</title>
	<meta
		name="description"
		content="Choose a new password for your Catalyst account."
	/>
</svelte:head>

<AuthShell
	title="Reset your password"
	lead="Choose a new password for your account."
>
	{#if !token}
		<div
			class="rounded-xl border border-lcc-error/25 bg-lcc-error/5 px-4 py-3 text-sm leading-5 text-lcc-error"
			role="alert"
		>
			This reset link is invalid. Request a new link.
		</div>
		<a href="/forgot-password" class={`mt-6 inline-flex ${linkClass}`}>Request a new link</a>
	{:else if done}
		<div
			class="rounded-xl border border-lcc-success/25 bg-lcc-success/5 px-4 py-3 text-sm leading-5 text-lcc-ink"
			role="status"
		>
			You updated your password. Sign in with the new password.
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
						class="rounded-xl border border-lcc-error/25 bg-lcc-error/5 px-4 py-3 text-sm leading-5 text-lcc-error"
						role="alert"
						aria-live="polite"
					>
						<p>{serverError}</p>
						<a href="/forgot-password" class={`mt-2 inline-flex text-sm ${linkClass}`}>Request a new link</a>
					</div>
				{/if}

				<form.Field name="password">
					{#snippet children(field)}
						<div>
							<label for="password" class={labelClass}>New password</label>
							<input
								id="password"
								name="password"
								type="password"
								class={inputClass}
								autocomplete="new-password"
								placeholder="Create a password"
								maxlength={PASSWORD_MAX_LENGTH}
								value={field.state.value}
								onblur={field.handleBlur}
								oninput={(event) => field.handleChange(event.currentTarget.value)}
							/>
							<PasswordPolicy value={field.state.value} class="mt-3" />
							{#if field.state.meta.isTouched && field.state.meta.errors.length > 0}
								<p class={errorClass} role="alert">{field.state.meta.errors[0]?.message}</p>
							{/if}
						</div>
					{/snippet}
				</form.Field>

				<form.Field name="confirmPassword">
					{#snippet children(field)}
						<div>
							<label for="confirmPassword" class={labelClass}>Confirm password</label>
							<input
								id="confirmPassword"
								name="confirmPassword"
								type="password"
								class={inputClass}
								autocomplete="new-password"
								placeholder="Enter the password again"
								value={field.state.value}
								onblur={field.handleBlur}
								oninput={(event) => field.handleChange(event.currentTarget.value)}
							/>
							{#if field.state.meta.isTouched && field.state.meta.errors.length > 0}
								<p class={errorClass} role="alert">{field.state.meta.errors[0]?.message}</p>
							{/if}
						</div>
					{/snippet}
				</form.Field>

				<form.Subscribe selector={(state: typeof form.state): SubmitState => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}>
					{#snippet children(state: SubmitState)}
						<button type="submit" class={buttonClass} disabled={!mounted || !state.canSubmit || state.isSubmitting}>
							{state.isSubmitting ? 'Saving...' : 'Save new password'}
						</button>
					{/snippet}
				</form.Subscribe>
			</fieldset>
		</form>
	{/if}
</AuthShell>
