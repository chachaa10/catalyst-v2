<script lang="ts">
	import { createForm } from '@tanstack/svelte-form';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { z } from 'zod';
	import {
		PASSWORD_MAX_LENGTH,
		PASSWORD_MIN_LENGTH,
		PASSWORD_POLICY_MESSAGE,
	} from '@catalyst-v2/auth/password-policy';

	import PasswordPolicy from '#lib/ui/password-policy.svelte';

	let { switchToSignIn }: { switchToSignIn: () => void } = $props();

	let mounted = $state(false);
	let serverError = $state<string | null>(null);
	let showPassword = $state(false);

	onMount(() => {
		mounted = true;
	});

	const validationSchema = z.object({
		acceptTerms: z.boolean().refine((value) => value, 'Confirm that you can represent this company.'),
		address: z.string().trim().min(5, 'Enter the company address.'),
		companyName: z.string().trim().min(2, 'Enter the company name.'),
		contactName: z.string().trim().min(2, 'Enter the contact person.'),
		email: z.email('Enter a valid work email.'),
		industry: z.string().trim().min(2, 'Enter the industry.'),
		password: z
			.string()
			.min(PASSWORD_MIN_LENGTH, PASSWORD_POLICY_MESSAGE)
			.max(PASSWORD_MAX_LENGTH, 'Use 128 characters or fewer.')
			.regex(/[0-9]/u, PASSWORD_POLICY_MESSAGE)
			.regex(/[^A-Za-z0-9\s]/u, PASSWORD_POLICY_MESSAGE)
	});

	const form = createForm(() => ({
		defaultValues: {
			acceptTerms: false,
			address: '',
			companyName: '',
			contactName: '',
			email: '',
			industry: '',
			password: ''
		},
		onSubmit: async ({ value }) => {
			serverError = null;
			try {
				const response = await fetch('/api/signup/employer', {
					body: JSON.stringify({
						address: value.address,
						companyName: value.companyName,
						contactName: value.contactName,
						email: value.email,
						industry: value.industry,
						password: value.password
					}),
					headers: { 'content-type': 'application/json' },
					method: 'POST'
				});

				if (!response.ok) {
					const payload = (await response.json().catch(() => null)) as { message?: string } | null;
					serverError =
						response.status === 429
							? 'Too many attempts. Wait a moment and try again.'
							: (payload?.message ?? 'We could not create the account. Try again.');
					return;
				}

				switchToSignIn();
				await goto('/login?verify=1');
			} catch {
				serverError = 'The sign-up service is unavailable. Try again.';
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

		<form.Field name="companyName">
			{#snippet children(field)}
				<div>
					<label for="companyName" class={labelClass}>Company name</label>
					<input
						id="companyName"
						name="companyName"
						type="text"
						class={inputClass}
						autocomplete="organization"
						placeholder="e.g. Acme Innovations Corp."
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

		<form.Field name="industry">
			{#snippet children(field)}
				<div>
					<label for="industry" class={labelClass}>Industry</label>
					<input
						id="industry"
						name="industry"
						type="text"
						class={inputClass}
						autocomplete="off"
						placeholder="e.g. Software and IT services"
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

		<form.Field name="address">
			{#snippet children(field)}
				<div>
					<label for="address" class={labelClass}>Company address</label>
					<input
						id="address"
						name="address"
						type="text"
						class={inputClass}
						autocomplete="street-address"
						placeholder="Street, city, province"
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

		<form.Field name="contactName">
			{#snippet children(field)}
				<div>
					<label for="contactName" class={labelClass}>Contact person</label>
					<input
						id="contactName"
						name="contactName"
						type="text"
						class={inputClass}
						autocomplete="name"
						placeholder="Full name of the company coordinator"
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

		<form.Field name="email">
			{#snippet children(field)}
				<div>
					<label for="email" class={labelClass}>Work email</label>
					<input
						id="email"
						name="email"
						type="email"
						class={inputClass}
						autocomplete="email"
						placeholder="name@company.com"
						value={field.state.value}
						onblur={field.handleBlur}
						oninput={(event) => field.handleChange(event.currentTarget.value)}
					/>
					<p class={helperClass}>Use the email you check for company business.</p>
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
							autocomplete="new-password"
							placeholder="Create a password"
							maxlength={PASSWORD_MAX_LENGTH}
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
					<PasswordPolicy value={field.state.value} class="mt-3" />
					{#if field.state.meta.isTouched && field.state.meta.errors.length > 0}
						<p class={errorClass} role="alert">{field.state.meta.errors[0]?.message}</p>
					{/if}
				</div>
			{/snippet}
		</form.Field>

		<form.Field name="acceptTerms">
			{#snippet children(field)}
				<div>
					<label class="flex items-start gap-3 text-sm leading-6 text-lcc-stone">
						<input
							type="checkbox"
							class="mt-1 size-4 rounded border-lcc-line text-lcc-cobalt focus:ring-lcc-cobalt"
							checked={field.state.value}
							onblur={field.handleBlur}
							onchange={(event) => field.handleChange(event.currentTarget.checked)}
						/>
						<span>I confirm that I can represent this company and that the details are correct.</span>
					</label>
					{#if field.state.meta.isTouched && field.state.meta.errors.length > 0}
						<p class={errorClass} role="alert">{field.state.meta.errors[0]?.message}</p>
					{/if}
				</div>
			{/snippet}
		</form.Field>

		<form.Subscribe selector={(state: typeof form.state): SubmitState => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}>
			{#snippet children(state: SubmitState)}
				<button type="submit" class={buttonClass} disabled={!mounted || !state.canSubmit || state.isSubmitting}>
					{state.isSubmitting ? 'Creating account...' : 'Create account'}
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
		Already have an account?
		<button
			type="button"
			class="font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 transition hover:decoration-lcc-cobalt disabled:opacity-50"
			disabled={!mounted}
			onclick={switchToSignIn}
		>
			Sign in
		</button>
	</p>
	<p class="mt-3 text-xs leading-5 text-lcc-stone">Only employers can create an account. Other roles receive accounts from the OJT office.</p>
</div>
