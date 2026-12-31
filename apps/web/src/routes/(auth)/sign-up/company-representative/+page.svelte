<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import {
		Field,
		FieldContent,
		FieldError,
		FieldLabel,
		FieldLegend,
		FieldSet,
	} from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { tick, untrack } from "svelte";

	import AuthAlert from "#lib/auth/auth-alert.svelte";
	import AuthShell from "#lib/auth/auth-shell.svelte";
	import { focusFirstError } from "#lib/auth/focus-first-error.ts";
	import PasswordField from "#lib/auth/password-field.svelte";

	import type { ActionData } from "./$types";

	interface Props {
		form: ActionData;
	}

	let { form }: Props = $props();

	let submitting = $state(false);
	let address = $state(untrack(() => form?.values?.address ?? ""));
	let companyName = $state(untrack(() => form?.values?.companyName ?? ""));
	let contactName = $state(untrack(() => form?.values?.contactName ?? ""));
	let email = $state(untrack(() => form?.values?.email ?? ""));
	let industry = $state(untrack(() => form?.values?.industry ?? ""));
	let passwordValue = $state("");
	let acceptTermsChecked = $state(untrack(() => form?.values?.acceptTerms ?? false));
	let submittedValues = $state<Record<string, string | boolean>>({});

	const currentValues: Record<string, string | boolean> = $derived({
		acceptTerms: acceptTermsChecked,
		address,
		companyName,
		contactName,
		email,
		industry,
		password: passwordValue,
	});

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
	<title>Company Representative sign up · Catalyst</title>
	<meta
		name="description"
		content="Register a company account for the Catalyst Internship Portal."
	/>
</svelte:head>

<AuthShell
	title="Create a Company Representative account"
	lead="Use your work email to receive a verification link."
	wide
>
	{#if form?.error}
		<div class="mb-4">
			<AuthAlert>{form.error}</AuthAlert>
		</div>
	{/if}

	<form
		novalidate
		method="POST"
		class="flex flex-col gap-3"
		use:enhance={() => {
			submittedValues = { ...currentValues };
			submitting = true;

			return async ({ update }) => {
				submitting = false;
				await update();
				passwordValue = "";
				submittedValues["password"] = "";
				await tick();
				focusFirstError();
			};
		}}
	>
		<FieldSet>
			<FieldLegend class="sr-only">Company details</FieldLegend>

			<div class="auth-pairs grid grid-cols-1 gap-3 min-[541px]:grid-cols-2">
				<FormField error={errors?.["companyName"]} id="companyName" label="Company name">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="companyName"
							type="text"
							autocomplete="organization"
							required
							bind:value={companyName}
							placeholder="Acme Corporation"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
							class="h-10 text-base md:text-base"
						/>
					{/snippet}
				</FormField>

				<FormField error={errors?.["industry"]} id="industry" label="Industry">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="industry"
							type="text"
							autocomplete="off"
							required
							bind:value={industry}
							placeholder="Information technology"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
							class="h-10 text-base md:text-base"
						/>
					{/snippet}
				</FormField>
			</div>

			<FormField error={errors?.["address"]} id="address" label="Office address">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="address"
						type="text"
						autocomplete="street-address"
						required
						bind:value={address}
						placeholder="Street, city, province"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
						class="h-10 text-base md:text-base"
					/>
				{/snippet}
			</FormField>
		</FieldSet>

		<FieldSet>
			<FieldLegend class="sr-only">Your account</FieldLegend>

			<div class="auth-pairs grid grid-cols-1 gap-3 min-[541px]:grid-cols-2">
				<FormField error={errors?.["contactName"]} id="contactName" label="Contact person">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="contactName"
							type="text"
							autocomplete="name"
							required
							bind:value={contactName}
							placeholder="Maria Santos"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
							class="h-10 text-base md:text-base"
						/>
					{/snippet}
				</FormField>

				<FormField error={errors?.["email"]} id="email" label="Work email">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="email"
							type="email"
							autocomplete="email"
							spellcheck={false}
							required
							bind:value={email}
							placeholder="you@company.com"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
							class="h-10 text-base md:text-base"
						/>
					{/snippet}
				</FormField>
			</div>

			<PasswordField
				id="password"
				name="password"
				label="Password"
				autocomplete="new-password"
				placeholder="Create a strong password"
				minlength={8}
				maxlength={128}
				showRequirements
				error={errors?.["password"]}
				bind:value={passwordValue}
			/>
		</FieldSet>

		<Field
			orientation="horizontal"
			class="auth-consent items-start gap-3"
			data-invalid={errors?.["acceptTerms"] ? true : undefined}
		>
			<Checkbox
				id="acceptTerms"
				name="acceptTerms"
				value="on"
				class="mt-0.5"
				bind:checked={acceptTermsChecked}
				aria-invalid={errors?.["acceptTerms"] ? true : undefined}
				aria-describedby={errors?.["acceptTerms"]
					? "acceptTerms-error"
					: undefined}
			/>
			<FieldContent>
				<FieldLabel for="acceptTerms">
					<span>
						I accept the
						<a
							href={resolve(toAppPath("/terms-and-conditions"))}
							class="font-medium text-state-info-ink underline underline-offset-4 hover:underline"
						>
							Terms and Conditions
						</a>
						and I acknowledge the
						<a
							href={resolve(toAppPath("/privacy"))}
							class="font-medium text-state-info-ink underline underline-offset-4 hover:underline"
						>
							Data Privacy Notice
						</a>
						.
					</span>
				</FieldLabel>
				{#if errors?.["acceptTerms"]}
					<FieldError id="acceptTerms-error">
						{errors["acceptTerms"]}
					</FieldError>
				{/if}
			</FieldContent>
		</Field>

		<Button
			type="submit"
			disabled={submitting}
			aria-busy={submitting}
			class="h-10 w-full text-base"
		>
			{submitting ? "Creating account…" : "Create company account"}
		</Button>
	</form>

	<p class="auth-secondary">
		Already have an account?<a href={resolve(toAppPath("login"))}>Sign in</a>
	</p>
</AuthShell>
