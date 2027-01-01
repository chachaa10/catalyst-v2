<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import SendIcon from "@hugeicons/core-free-icons/SendIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { numericDigits } from "#lib/input-format.ts";
	import { settle } from "#lib/settle.ts";

	import { displayValue } from "./helpers.ts";
	import type { ProfileActionData } from "./types.ts";

	interface Props {
		action: string;
		form: ProfileActionData | undefined;
		profile: StudentProfileView;
	}

	let { action, form, profile }: Props = $props();

	let busy = $state(false);
	let givenName = $state(untrack(() => profile.givenName));
	let middleName = $state(untrack(() => profile.middleName));
	let surname = $state(untrack(() => profile.surname));
	let extensionName = $state(untrack(() => profile.extensionName));
	let studentId = $state(untrack(() => numericDigits(profile.studentId, 8)));
	let birthday = $state(untrack(() => profile.birthday ?? ""));
	let sex = $state(untrack(() => profile.sex ?? ""));
	let email = $state(untrack(() => profile.accountEmail));
	let reason = $state("");

	const sexOptions = [
		{ label: "Male", value: "Male" },
		{ label: "Female", value: "Female" },
	] as const;

	const active = $derived(form?.intent === "correction" ? form : undefined);
	const error = $derived(active?.error);
	const fieldErrors = $derived(active?.fieldErrors ?? {});
	const saved = $derived(error === undefined ? active?.saved : undefined);
</script>

<div class="flex flex-col gap-4">
	{#if error}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>Correction request not sent</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if saved}
		<Alert.Root class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink">
			<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
			<Alert.Title>{saved.title}</Alert.Title>
			<Alert.Description class="text-foreground/80">
				<p>{saved.text}</p>
				{#if saved.changes && saved.changes.length > 0}
					<ul class="list-disc ps-4">
						{#each saved.changes as change (change.label)}
							<li>
								{change.label}: {displayValue(change.before)} → {displayValue(change.after)}
							</li>
						{/each}
					</ul>
				{/if}
			</Alert.Description>
		</Alert.Root>
	{/if}

	<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
		<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		<Alert.Title>Admin decides protected changes</Alert.Title>
		<Alert.Description class="text-foreground/80">
			Change only the fields that need a correction. Sending this form does not change your
			record. Admin reviews the request. Email verification for a new address is handled by
			Admin and is outside this release.
		</Alert.Description>
	</Alert.Root>

	<form
		novalidate
		method="POST"
		{action}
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
		<Field.FieldSet>
			<Field.FieldLegend variant="label">Protected fields</Field.FieldLegend>
			<Field.FieldDescription>
				Fields are prefilled with your current record. Only changed fields are sent.
			</Field.FieldDescription>
			<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">
				<FormField
					error={fieldErrors["givenName"]}
					id="correction-given-name"
					label="Given name"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="givenName"
							bind:value={givenName}
							autocomplete="given-name"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField
					error={fieldErrors["middleName"]}
					id="correction-middle-name"
					label="Middle name"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="middleName"
							bind:value={middleName}
							autocomplete="additional-name"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField
					error={fieldErrors["surname"]}
					id="correction-surname"
					label="Surname"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="surname"
							bind:value={surname}
							autocomplete="family-name"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField
					error={fieldErrors["extensionName"]}
					id="correction-extension"
					label="Extension name"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="extensionName"
							bind:value={extensionName}
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField
					error={fieldErrors["studentId"]}
					id="correction-student-id"
					label="Student ID"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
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
						/>
					{/snippet}
				</FormField>
				<FormField
					error={fieldErrors["birthday"]}
					id="correction-birthday"
					label="Birthday"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="birthday"
							type="date"
							bind:value={birthday}
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField
					error={fieldErrors["sex"]}
					id="correction-sex"
					label="Sex"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root
							type="single"
							name="sex"
							items={[...sexOptions]}
							bind:value={sex}
						>
							<Select.Trigger
								id={id}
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
				<FormField
					error={fieldErrors["email"]}
					id="correction-email"
					label="Account email"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="email"
							type="email"
							bind:value={email}
							autocomplete="email"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
			</Field.FieldGroup>
		</Field.FieldSet>

		<FormField
			error={fieldErrors["reason"]}
			hint="Use at least 10 characters. The reason is shown to Admin with the changed fields."
			id="correction-reason"
			label="Reason for the correction"
		>
			{#snippet children({ ariaInvalid, describedBy, id })}
				<Textarea
					{id}
					name="reason"
					rows={3}
					bind:value={reason}
					placeholder="Explain what is wrong and what the correct value should be."
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
				/>
			{/snippet}
		</FormField>

		<div>
			<Button type="submit" class="min-h-11" disabled={busy} aria-busy={busy}>
				{#if busy}
					<Spinner data-icon="inline-start" />
					Sending correction request…
				{:else}
					<HugeiconsIcon icon={SendIcon} data-icon="inline-start" aria-hidden="true" />
					Send correction request
				{/if}
			</Button>
		</div>
	</form>
</div>
