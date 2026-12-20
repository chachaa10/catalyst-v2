<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import SendIcon from "@hugeicons/core-free-icons/SendIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { CorrectionPrefill } from "@catalyst-v2/core/requests";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { settle } from "#lib/settle.ts";

	import { textOption } from "./helpers.ts";
	import type { RequestActionData } from "./types.ts";

	interface Props {
		correction: CorrectionPrefill;
		form: RequestActionData | undefined;
	}

	let { correction, form }: Props = $props();

	const active = $derived(form?.intent === "correction" ? form : undefined);
	const error = $derived(active?.error);
	const fieldErrors = $derived(active?.fieldErrors ?? {});

	const values = $derived<Record<string, string | boolean>>(
		active?.values ?? {}
	);

	let givenName = $state(untrack(() => textOption(values["givenName"], correction.givenName)));
	let middleName = $state(untrack(() => textOption(values["middleName"], correction.middleName)));
	let surname = $state(untrack(() => textOption(values["surname"], correction.surname)));

	let extensionName = $state(
		untrack(() => textOption(values["extensionName"], correction.extensionName))
	);

	let studentId = $state(untrack(() => textOption(values["studentId"], correction.studentId)));
	let birthday = $state(untrack(() => textOption(values["birthday"], correction.birthday)));
	let gender = $state(untrack(() => textOption(values["gender"], correction.gender)));
	let email = $state(untrack(() => textOption(values["email"], correction.email)));
	let reason = $state(untrack(() => textOption(values["reason"], "")));
	let busy = $state(false);

	const id = $props.id();
</script>

<form
	novalidate
	method="POST"
	action="?type=correction&/createCorrection"
	class="flex flex-col gap-5"
	use:enhance={() => {
		busy = true;
		return async ({ update }) => {
			const outcome = await settle(() => update({ reset: false }));
			busy = false;
			if (!outcome.ok) {
				throw outcome.error;
			}
		};
	}}
>
	{#if error}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>Correction request not submitted</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}

	<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
		<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		<Alert.Title>Admin decides protected changes</Alert.Title>
		<Alert.Description class="text-foreground/80">
			<p>
				Fields are prefilled with your current record. Only the fields you change are sent.
				Current values stay in effect until Admin approves the request.
			</p>
			<p>
				Email verification for a new address and academic changes to program, year level
				or section are handled by Admin outside this form in this release.
			</p>
			<p>
				File upload is not accepted on this form. You can attach supporting files in the
				request conversation after the request is created.
			</p>
		</Alert.Description>
	</Alert.Root>

	<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">
		<Field.Field data-invalid={fieldErrors["studentId"] !== undefined}>
			<Field.FieldLabel for={`${id}-student-id`}>Student ID</Field.FieldLabel>
			<Input
				id={`${id}-student-id`}
				name="studentId"
				bind:value={studentId}
				inputmode="numeric"
				maxlength={8}
				aria-invalid={fieldErrors["studentId"] !== undefined}
				class="min-h-11"
			/>
			{#if fieldErrors["studentId"]}
				<Field.FieldError>{fieldErrors["studentId"]}</Field.FieldError>
			{/if}
		</Field.Field>

		<Field.Field data-invalid={fieldErrors["email"] !== undefined}>
			<Field.FieldLabel for={`${id}-email`}>Account email</Field.FieldLabel>
			<Input
				id={`${id}-email`}
				name="email"
				type="email"
				autocomplete="email"
				bind:value={email}
				aria-invalid={fieldErrors["email"] !== undefined}
				class="min-h-11"
			/>
			{#if fieldErrors["email"]}
				<Field.FieldError>{fieldErrors["email"]}</Field.FieldError>
			{/if}
		</Field.Field>

		<Field.Field data-invalid={fieldErrors["givenName"] !== undefined}>
			<Field.FieldLabel for={`${id}-given-name`}>Given name</Field.FieldLabel>
			<Input
				id={`${id}-given-name`}
				name="givenName"
				autocomplete="given-name"
				bind:value={givenName}
				aria-invalid={fieldErrors["givenName"] !== undefined}
				class="min-h-11"
			/>
			{#if fieldErrors["givenName"]}
				<Field.FieldError>{fieldErrors["givenName"]}</Field.FieldError>
			{/if}
		</Field.Field>

		<Field.Field data-invalid={fieldErrors["middleName"] !== undefined}>
			<Field.FieldLabel for={`${id}-middle-name`}>
				Middle name (optional)
			</Field.FieldLabel>
			<Input
				id={`${id}-middle-name`}
				name="middleName"
				autocomplete="additional-name"
				bind:value={middleName}
				aria-invalid={fieldErrors["middleName"] !== undefined}
				class="min-h-11"
			/>
			{#if fieldErrors["middleName"]}
				<Field.FieldError>{fieldErrors["middleName"]}</Field.FieldError>
			{/if}
		</Field.Field>

		<Field.Field data-invalid={fieldErrors["surname"] !== undefined}>
			<Field.FieldLabel for={`${id}-surname`}>Surname</Field.FieldLabel>
			<Input
				id={`${id}-surname`}
				name="surname"
				autocomplete="family-name"
				bind:value={surname}
				aria-invalid={fieldErrors["surname"] !== undefined}
				class="min-h-11"
			/>
			{#if fieldErrors["surname"]}
				<Field.FieldError>{fieldErrors["surname"]}</Field.FieldError>
			{/if}
		</Field.Field>

		<Field.Field data-invalid={fieldErrors["extensionName"] !== undefined}>
			<Field.FieldLabel for={`${id}-extension`}>
				Extension name (optional)
			</Field.FieldLabel>
			<Input
				id={`${id}-extension`}
				name="extensionName"
				bind:value={extensionName}
				aria-invalid={fieldErrors["extensionName"] !== undefined}
				class="min-h-11"
			/>
			{#if fieldErrors["extensionName"]}
				<Field.FieldError>{fieldErrors["extensionName"]}</Field.FieldError>
			{/if}
		</Field.Field>

		<Field.Field data-invalid={fieldErrors["birthday"] !== undefined}>
			<Field.FieldLabel for={`${id}-birthday`}>
				Birthday (optional)
			</Field.FieldLabel>
			<Input
				id={`${id}-birthday`}
				name="birthday"
				type="date"
				bind:value={birthday}
				aria-invalid={fieldErrors["birthday"] !== undefined}
				class="min-h-11"
			/>
			{#if fieldErrors["birthday"]}
				<Field.FieldError>{fieldErrors["birthday"]}</Field.FieldError>
			{/if}
		</Field.Field>

		<Field.Field data-invalid={fieldErrors["gender"] !== undefined}>
			<Field.FieldLabel for={`${id}-gender`}>Gender (optional)</Field.FieldLabel>
			<Input
				id={`${id}-gender`}
				name="gender"
				bind:value={gender}
				aria-invalid={fieldErrors["gender"] !== undefined}
				class="min-h-11"
			/>
			{#if fieldErrors["gender"]}
				<Field.FieldError>{fieldErrors["gender"]}</Field.FieldError>
			{/if}
		</Field.Field>
	</Field.FieldGroup>

	<Field.Field data-invalid={fieldErrors["reason"] !== undefined}>
		<Field.FieldLabel for={`${id}-reason`}>Reason for the correction</Field.FieldLabel>
		<Textarea
			id={`${id}-reason`}
			name="reason"
			rows={3}
			maxlength={1000}
			bind:value={reason}
			placeholder="Explain what is wrong and what the correct value should be."
			aria-invalid={fieldErrors["reason"] !== undefined}
		/>
		<Field.FieldDescription>
			Use 10 to 1000 characters. Change at least one field. Admin sees the reason with the
			changed fields.
		</Field.FieldDescription>
		<p class="text-xs text-muted-foreground tabular-nums" aria-live="polite">
			{reason.length} / 1000 characters
		</p>
		{#if fieldErrors["reason"]}
			<Field.FieldError>{fieldErrors["reason"]}</Field.FieldError>
		{/if}
	</Field.Field>

	<div class="border-t border-border pt-4">
		<Button
			type="submit"
			class="min-h-11 w-full sm:w-auto"
			disabled={busy}
			aria-busy={busy}
		>
			{#if busy}
				<Spinner data-icon="inline-start" aria-label="Submitting correction request" />
				Submitting correction request…
			{:else}
				<HugeiconsIcon icon={SendIcon} data-icon="inline-start" aria-hidden="true" />
				Submit correction request
			{/if}
		</Button>
	</div>
</form>
