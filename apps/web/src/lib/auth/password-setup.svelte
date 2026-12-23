<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import { Button } from "#lib/components/ui/button/index.js";
	import { tick } from "svelte";

	import AuthShell from "#lib/auth/auth-shell.svelte";
	import { focusFirstError } from "#lib/auth/focus-first-error.ts";
	import PasswordField from "#lib/auth/password-field.svelte";



	interface Props {
		activation?:boolean;data:{token:string;assisted?:boolean};
		form:{done:boolean;error?:string|undefined;errors?:Record<string,string|undefined>|undefined}|null;
	}

	let { data, form,activation=false }: Props = $props();

	let submitting = $state(false);
	let passwordValue = $state("");
	let confirmValue = $state("");
	let submittedValues = $state<Record<string, string>>({});

	const currentValues: Record<string, string> = $derived({
		confirmPassword: confirmValue,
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

	const done = $derived(Boolean(form?.done));

	const missingToken = $derived(
		!done && ((!data.assisted && !data.token) || Boolean(form?.error))
	);

	const title = $derived.by(() => {
		if (done) {
			return activation?"Account activated":"Password updated";
		}

		if (missingToken) {
			return activation?"Invitation unavailable":"Reset link unavailable";
		}

		return activation?"Activate your account":"Set a new password";
	});

	const lead = $derived.by(() => {
		if (done) {
			return "You can now sign in with the new password.";
		}

		if (missingToken) {
			return activation?"Ask your school for a new invitation.":"This reset link is invalid or expired.";
		}

		return "Choose a new password you do not use anywhere else.";
	});
</script>

<svelte:head>
	<title>{activation?"Activate account":"Reset password"} · Catalyst</title>
	<meta
		name="description"
		content="Choose a new password for your Catalyst account."
	/>
</svelte:head>

<AuthShell
	{title}
	{lead}
	backHref={done || missingToken ? undefined : "/login"}
>
	{#if done}
		<div class="flex flex-col gap-5">
			<Button href={activation ? "/login" : "/login?reset=1"} class="h-11 w-full text-base">
				Continue to sign in
			</Button>
		</div>
	{:else if missingToken}
		<div class="flex flex-col gap-5">
			{#if !activation}<Button href="/forgot-password" class="h-11 w-full text-base">
				Request a new link
			</Button>{/if}

			<p class="text-center text-sm leading-6 text-muted-foreground">
				<a
					href={resolve(toAppPath("login"))}
					class="inline-flex min-h-11 items-center font-medium text-state-info-ink underline-offset-4 hover:underline"
				>
					Back to sign in
				</a>
			</p>
		</div>
	{:else}
		<form
			novalidate
			method="POST"
			class="flex flex-col gap-4"
			use:enhance={() => {
				submittedValues = { password: "", confirmPassword: confirmValue };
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
			{#if data.assisted}
<PasswordField id="temporaryPassword" name="temporaryPassword" label="Temporary password" autocomplete="one-time-code" placeholder="Enter the password from your school" error={errors?.["temporaryPassword"]} />
{:else}
<input type="hidden" name="token" value={data.token} />
{/if}

			<PasswordField
				id="password"
				name="password"
				label="New password"
				autocomplete="new-password"
				placeholder="Create a strong password"
				minlength={8}
				maxlength={128}
				showRequirements
				error={errors?.["password"]}
				bind:value={passwordValue}
			/>

			<PasswordField
				id="confirmPassword"
				name="confirmPassword"
				label="Repeat new password"
				autocomplete="new-password"
				placeholder="Repeat the new password"
				showLabel="Show repeated password"
				hideLabel="Hide repeated password"
				error={errors?.["confirmPassword"]}
				bind:value={confirmValue}
			/>

			<Button
				type="submit"
				disabled={submitting}
				aria-busy={submitting}
				class="h-11 w-full text-base"
			>
				{#if activation}{submitting?"Activating…":"Activate account"}{:else}{submitting ? "Updating password…" : "Update password"}{/if}
			</Button>
		</form>
	{/if}
</AuthShell>
