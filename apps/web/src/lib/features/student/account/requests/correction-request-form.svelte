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
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { numericDigits } from "#lib/input-format.ts";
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

	let studentId = $state(
		untrack(() => numericDigits(textOption(values["studentId"], correction.studentId), 8))
	);

	let birthday = $state(untrack(() => textOption(values["birthday"], correction.birthday)));
	let sex = $state(untrack(() => textOption(values["sex"], correction.sex)));
	let email = $state(untrack(() => textOption(values["email"], correction.email)));
	let reason = $state(untrack(() => textOption(values["reason"], "")));
	let busy = $state(false);

	const sexOptions = [
		{ label: "Male", value: "Male" },
		{ label: "Female", value: "Female" },
	] as const;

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

	<div class="grid gap-4 sm:grid-cols-2">
		<FormField error={fieldErrors["studentId"]} id={`${id}-student-id`} label="Student ID">
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="studentId"
					value={studentId}
					oninput={(event) => {
						const next = numericDigits(event.currentTarget.value, 8);
						event.currentTarget.value = next;
						studentId = next;
					}}
					inputmode="numeric"
					pattern="[0-9]*"
					maxlength={8}
					placeholder="00000000"
					autocomplete="off"
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
					class="min-h-11"
				/>
			{/snippet}
		</FormField>

		<FormField error={fieldErrors["email"]} id={`${id}-email`} label="Account email">
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="email"
					type="email"
					autocomplete="email"
					bind:value={email}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
					class="min-h-11"
				/>
			{/snippet}
		</FormField>

		<FormField error={fieldErrors["givenName"]} id={`${id}-given-name`} label="Given name">
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="givenName"
					autocomplete="given-name"
					bind:value={givenName}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
					class="min-h-11"
				/>
			{/snippet}
		</FormField>

		<FormField
			error={fieldErrors["middleName"]}
			id={`${id}-middle-name`}
			label="Middle name"
			optional
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="middleName"
					autocomplete="additional-name"
					bind:value={middleName}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
					class="min-h-11"
				/>
			{/snippet}
		</FormField>

		<FormField error={fieldErrors["surname"]} id={`${id}-surname`} label="Surname">
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="surname"
					autocomplete="family-name"
					bind:value={surname}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
					class="min-h-11"
				/>
			{/snippet}
		</FormField>

		<FormField
			error={fieldErrors["extensionName"]}
			id={`${id}-extension`}
			label="Extension name"
			optional
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="extensionName"
					bind:value={extensionName}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
					class="min-h-11"
				/>
			{/snippet}
		</FormField>

		<FormField
			error={fieldErrors["birthday"]}
			id={`${id}-birthday`}
			label="Birthday"
			optional
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="birthday"
					type="date"
					bind:value={birthday}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
					class="min-h-11"
				/>
			{/snippet}
		</FormField>

		<FormField error={fieldErrors["sex"]} id={`${id}-sex`} label="Sex" optional>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Select.Root
					type="single"
					name="sex"
					items={[...sexOptions]}
					bind:value={sex}
				>
					<Select.Trigger
						id={fieldId}
						class="min-h-11 w-full"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					>
						<Select.Value placeholder="Choose Male or Female" />
					</Select.Trigger>
					<Select.Content>
						<Select.Group>
							{#each sexOptions as option (option.value)}
								<Select.Item value={option.value} label={option.label}>
									{option.label}
								</Select.Item>
							{/each}
						</Select.Group>
					</Select.Content>
				</Select.Root>
			{/snippet}
		</FormField>
	</div>

	<FormField
		error={fieldErrors["reason"]}
		hint="Use 10 to 1000 characters. Change at least one field. Admin sees the reason with the changed fields."
		id={`${id}-reason`}
		label="Reason for the correction"
	>
		{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
			<Textarea
				id={fieldId}
				name="reason"
				rows={3}
				maxlength={1000}
				bind:value={reason}
				placeholder="Explain what is wrong and what the correct value should be."
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			/>
			<p class="text-xs text-muted-foreground tabular-nums" aria-live="polite">
				{reason.length} / 1000 characters
			</p>
		{/snippet}
	</FormField>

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
