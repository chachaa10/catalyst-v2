<script lang="ts">
	import { createForm } from '@tanstack/svelte-form';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { z } from 'zod';

	let { switchToSignUp }: { switchToSignUp: () => void } = $props();

	let mounted = $state(false);
	let serverError = $state<string | null>(null);
	let showPassword = $state(false);
	let emailNotVerified = $state(false);
	let resendMessage = $state<string | null>(null);

	let resendStatus = $state<'idle' | 'sending'>('idle');

	onMount(() => {
		mounted = true;
	});

	const validationSchema = z.object({
		identifier: z.string().trim().min(1, 'Enter your email or student number.'),
		password: z.string().min(1, 'Enter your password.')
	});

	const form = createForm(() => ({
		defaultValues: { identifier: '', password: '' },
		onSubmit: async ({ value }) => {
			serverError = null;
			emailNotVerified = false;
			resendMessage = null;
			resendStatus = 'idle';
			try {
				const response = await fetch('/api/login', {
					body: JSON.stringify(value),
					headers: { 'content-type': 'application/json' },
					method: 'POST'
				});

				if (!response.ok) {
					if (response.status === 403) {
						const payload = (await response.json().catch(() => null)) as {
							code?: string;
							message?: string;
						} | null;

						if (payload?.code === 'EMAIL_NOT_VERIFIED') {
							emailNotVerified = true;
							serverError = payload.message ?? 'Verify your email before you sign in.';
							return;
						}

						if (payload?.code === 'ACCOUNT_DEACTIVATED') {
							serverError = payload.message ?? 'This account is deactivated.';
							return;
						}
					}

					serverError =
						response.status === 429
							? 'Too many attempts. Wait a moment and try again.'
							: 'The account or password is incorrect.';
					return;
				}

				await goto('/dashboard');
			} catch {
				serverError = 'The sign-in service is unavailable. Try again.';
			}
		},
		validators: {
			onSubmit: validationSchema
		}
	}));

	const resendVerification = async () => {
		resendStatus = 'sending';
		resendMessage = null;

		try {
			const response = await fetch('/api/resend-verification', {
				body: JSON.stringify({ identifier: form.state.values.identifier }),
				headers: { 'content-type': 'application/json' },
				method: 'POST'
			});

			if (response.status === 429) {
				resendMessage = 'Too many requests. Wait a moment and try again.';
				resendStatus = 'idle';
				return;
			}

			resendMessage = 'If the account needs verification, an email is on the way.';
			resendStatus = 'idle';
		} catch {
			resendMessage = 'The verification service is unavailable. Try again.';
			resendStatus = 'idle';
		}
	};

	type SubmitState = Pick<typeof form.state, 'canSubmit' | 'isSubmitting'>;

	const labelClass = 'mb-2 block text-sm font-semibold text-lcc-ink';
	const inputClass =
		'h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none transition placeholder:text-lcc-stone/55 focus:border-lcc-cobalt focus:ring-4 focus:ring-lcc-cobalt-soft/70';
	const helperClass = 'mt-2 text-xs leading-5 text-lcc-stone';
	const errorClass = 'mt-2 text-sm leading-5 text-lcc-error';
	const buttonClass =
		'inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white transition hover:bg-lcc-cobalt-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt disabled:cursor-not-allowed disabled:opacity-50';
</script>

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
				<div class="flex gap-3">
					<svg class="mt-0.5 size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
						<circle cx="12" cy="12" r="9" />
						<path d="M12 8v4.5M12 16h.01" stroke-linecap="round" />
					</svg>
					<p>{serverError}</p>
				</div>
				{#if emailNotVerified}
					<button
						type="button"
						class="mt-3 inline-flex h-10 items-center justify-center rounded-lg border border-lcc-cobalt/30 px-4 text-sm font-semibold text-lcc-cobalt-deep transition hover:border-lcc-cobalt disabled:cursor-not-allowed disabled:opacity-50"
						disabled={resendStatus === 'sending'}
						onclick={resendVerification}
					>
						{resendStatus === 'sending' ? 'Sending...' : 'Resend verification email'}
					</button>
					{#if resendMessage}
						<p class="mt-2 text-xs leading-5 text-lcc-stone" role="status">{resendMessage}</p>
					{/if}
				{/if}
			</div>
		{/if}

		<form.Field name="identifier">
			{#snippet children(field)}
				<div>
					<label for="identifier" class={labelClass}>Email or student number</label>
					<input
						id="identifier"
						name="identifier"
						type="text"
						class={inputClass}
						autocomplete="username"
						autocapitalize="none"
						spellcheck="false"
						placeholder="you@school.edu.ph or 12341234"
						value={field.state.value}
						onblur={field.handleBlur}
						oninput={(event) => field.handleChange(event.currentTarget.value)}
					/>
					<p class={helperClass}>Students use their student number. Staff and employers use their email.</p>
					{#if field.state.meta.isTouched && field.state.meta.errors.length > 0}
						<p class={errorClass} role="alert">{field.state.meta.errors[0]?.message}</p>
					{/if}
				</div>
			{/snippet}
		</form.Field>

		<form.Field name="password">
			{#snippet children(field)}
				<div>
					<label for="password" class={labelClass}>Password</label>
					<div class="relative">
						<input
							id="password"
							name="password"
							type={showPassword ? 'text' : 'password'}
							class={`${inputClass} pr-12`}
							autocomplete="current-password"
							placeholder="Your password"
							value={field.state.value}
							onblur={field.handleBlur}
							oninput={(event) => field.handleChange(event.currentTarget.value)}
						/>
						<button
							type="button"
							class="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-lcc-stone transition hover:text-lcc-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-lcc-cobalt"
							aria-label={showPassword ? 'Hide password' : 'Show password'}
							onclick={() => (showPassword = !showPassword)}
						>
							{#if showPassword}
								<svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
									<path d="M3 3l18 18" stroke-linecap="round" />
									<path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" stroke-linecap="round" />
									<path d="M7.2 7.6C4.6 9.1 2.8 12 2.8 12s3.4 5.6 9.2 5.6c1.3 0 2.5-.3 3.6-.7M12.8 6.5c4.4.3 8.4 5.5 8.4 5.5s-.8 1.3-2.2 2.6" stroke-linecap="round" />
								</svg>
							{:else}
								<svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
									<path d="M2.4 12s3.5-5.7 9.6-5.7 9.6 5.7 9.6 5.7-3.5 5.7-9.6 5.7S2.4 12 2.4 12Z" stroke-linejoin="round" />
									<circle cx="12" cy="12" r="2.6" />
								</svg>
							{/if}
						</button>
					</div>
					{#if field.state.meta.isTouched && field.state.meta.errors.length > 0}
						<p class={errorClass} role="alert">{field.state.meta.errors[0]?.message}</p>
					{/if}
				</div>
			{/snippet}
		</form.Field>

		<div class="flex justify-end">
			<a
				href="/forgot-password"
				class="text-sm font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 transition hover:decoration-lcc-cobalt"
			>
				Forgot password?
			</a>
		</div>

		<form.Subscribe selector={(state: typeof form.state): SubmitState => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}>
			{#snippet children(state: SubmitState)}
				<button type="submit" class={buttonClass} disabled={!mounted || !state.canSubmit || state.isSubmitting}>
					{state.isSubmitting ? 'Signing in...' : 'Sign in'}
					{#if !state.isSubmitting}
						<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
							<path d="M5 12h14M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
						</svg>
					{/if}
				</button>
			{/snippet}
		</form.Subscribe>
	</fieldset>
</form>

<div class="mt-8 border-t border-lcc-line pt-6">
	<p class="text-sm text-lcc-stone">
		New here?
		<button
			type="button"
			class="font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 transition hover:decoration-lcc-cobalt disabled:opacity-50"
			disabled={!mounted}
			onclick={switchToSignUp}
		>
			Create a company account
		</button>
	</p>
	<p class="mt-3 text-xs leading-5 text-lcc-stone">Students, advisers, and auditors receive accounts from the OJT office.</p>
</div>
