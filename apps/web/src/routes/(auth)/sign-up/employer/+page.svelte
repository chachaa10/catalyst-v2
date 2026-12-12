<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";

	import AuthShell from "#lib/auth/auth-shell.svelte";
	import PasswordRequirements from "#lib/auth/password-requirements.svelte";

	import type { ActionData } from "./$types";

	interface Props {
		form: ActionData;
	}

	let { form }: Props = $props();

	let submitting = $state(false);
	let passwordValue = $state("");
	let acceptTermsChecked = $state(form?.values?.acceptTerms ?? false);
</script>

<svelte:head>
	<title>Employer sign up · Catalyst</title>
	<meta
		name="description"
		content="Register a company account for the Catalyst Internship Portal."
	/>
</svelte:head>

<AuthShell
	title="Create an employer account"
	lead="Register your company and the work email for your account. Catalyst will send a verification link to that address."
>
	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm leading-5 text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<form
		method="POST"
		class="mt-6 flex flex-col gap-5"
		use:enhance={() => {
			submitting = true;

			return async ({ update }) => {
				submitting = false;
				await update();
			};
		}}
	>
		<Field data-invalid={form?.errors?.companyName ? true : undefined}>
			<FieldLabel for="companyName">Company name</FieldLabel>
			<Input
				id="companyName"
				name="companyName"
				type="text"
				autocomplete="organization"
				required
				value={form?.values?.companyName ?? ""}
				placeholder="Acme Corporation"
				class="min-h-11"
			/>
			{#if form?.error}
				<FieldError>Enter the company name.</FieldError>
			{/if}
			{#if form?.errors?.companyName}
				<FieldError>{form.errors.companyName}</FieldError>
			{/if}
		</Field>

		<Field data-invalid={form?.errors?.contactName ? true : undefined}>
			<FieldLabel for="contactName">Contact person</FieldLabel>
			<Input
				id="contactName"
				name="contactName"
				type="text"
				autocomplete="name"
				required
				value={form?.values?.contactName ?? ""}
				placeholder="Maria Santos"
				class="min-h-11"
			/>
			{#if form?.error}
				<FieldError>Enter the contact person name.</FieldError>
			{/if}
			{#if form?.errors?.contactName}
				<FieldError>{form.errors.contactName}</FieldError>
			{/if}
		</Field>

		<Field data-invalid={form?.errors?.email ? true : undefined}>
			<FieldLabel for="email">Work email</FieldLabel>
			<Input
				id="email"
				name="email"
				type="email"
				autocomplete="email"
				spellcheck={false}
				required
				value={form?.values?.email ?? ""}
				placeholder="you@company.com"
				class="min-h-11"
			/>
			{#if form?.error}
				<FieldError>
					{!form?.values?.email
						? "Enter your work email address."
						: "Enter a valid email address."}
				</FieldError>
			{/if}
			{#if form?.errors?.email}
				<FieldError>{form.errors.email}</FieldError>
			{/if}
		</Field>

		<Field data-invalid={form?.errors?.password ? true : undefined}>
			<FieldLabel for="password">Password</FieldLabel>
			<Input
				id="password"
				name="password"
				type="password"
				autocomplete="new-password"
				required
				bind:value={passwordValue}
				placeholder="Create a strong password"
				minlength={8}
				maxlength={128}
				class="min-h-11"
			/>
			<PasswordRequirements value={passwordValue} />
			{#if form?.error}
				<FieldError>
					{!passwordValue
						? "Enter a password."
						: "Use at least 8 characters with one number and one symbol."}
				</FieldError>
			{/if}
			{#if form?.errors?.password}
				<FieldError>{form.errors.password}</FieldError>
			{/if}
		</Field>

		<Field data-invalid={form?.errors?.industry ? true : undefined}>
			<FieldLabel for="industry">Industry</FieldLabel>
			<Input
				id="industry"
				name="industry"
				type="text"
				autocomplete="off"
				required
				value={form?.values?.industry ?? ""}
				placeholder="Information technology"
				class="min-h-11"
			/>
			{#if form?.error}
				<FieldError>Enter the company industry.</FieldError>
			{/if}
			{#if form?.errors?.industry}
				<FieldError>{form.errors.industry}</FieldError>
			{/if}
		</Field>

		<Field data-invalid={form?.errors?.address ? true : undefined}>
			<FieldLabel for="address">Office address</FieldLabel>
			<Input
				id="address"
				name="address"
				type="text"
				autocomplete="street-address"
				required
				value={form?.values?.address ?? ""}
				placeholder="Street, city, province"
				class="min-h-11"
			/>
			{#if form?.error}
				<FieldError>Enter the office address.</FieldError>
			{/if}
			{#if form?.errors?.address}
				<FieldError>{form.errors.address}</FieldError>
			{/if}
		</Field>

		<Field data-invalid={form?.errors?.acceptTerms ? true : undefined}>
			<Checkbox
				id="acceptTerms"
				name="acceptTerms"
				value="on"
				bind:checked={acceptTermsChecked}
			/>
			<div class="flex flex-col">
				<FieldLabel for="acceptTerms">
					I accept the
					<a href="/terms-and-conditions">Terms and Conditions</a>
					and acknowledge the
					<a href="/privacy">Data Privacy Notice</a>.
				</FieldLabel>
				{#if form?.errors?.acceptTerms}
					<FieldError>{form.errors.acceptTerms}</FieldError>
				{/if}
			</div>
		</Field>

		<Button
			type="submit"
			disabled={submitting}
			aria-busy={submitting}
			class="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-70"
		>
			{submitting ? "Creating account…" : "Create company account"}
		</Button>
	</form>

	<p class="mt-6 text-sm leading-6 text-muted-foreground">
		Already have an account?
		<a
			href="/login"
			class="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
		>
			Sign in
		</a>
	</p>
</AuthShell>
