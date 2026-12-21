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
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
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
	let studentId = $state(untrack(() => profile.studentId));
	let birthday = $state(untrack(() => profile.birthday ?? ""));
	let gender = $state(untrack(() => profile.gender ?? ""));
	let email = $state(untrack(() => profile.accountEmail));
	let reason = $state("");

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
				<Field.Field data-invalid={fieldErrors["givenName"] !== undefined}>
					<Field.FieldLabel for="correction-given-name">Given name</Field.FieldLabel>
					<Input
						id="correction-given-name"
						name="givenName"
						bind:value={givenName}
						autocomplete="given-name"
						aria-invalid={fieldErrors["givenName"] !== undefined}
					/>
					{#if fieldErrors["givenName"]}
						<Field.FieldError>{fieldErrors["givenName"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field data-invalid={fieldErrors["middleName"] !== undefined}>
					<Field.FieldLabel for="correction-middle-name">Middle name (optional)</Field.FieldLabel>
					<Input
						id="correction-middle-name"
						name="middleName"
						bind:value={middleName}
						autocomplete="additional-name"
						aria-invalid={fieldErrors["middleName"] !== undefined}
					/>
					{#if fieldErrors["middleName"]}
						<Field.FieldError>{fieldErrors["middleName"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field data-invalid={fieldErrors["surname"] !== undefined}>
					<Field.FieldLabel for="correction-surname">Surname</Field.FieldLabel>
					<Input
						id="correction-surname"
						name="surname"
						bind:value={surname}
						autocomplete="family-name"
						aria-invalid={fieldErrors["surname"] !== undefined}
					/>
					{#if fieldErrors["surname"]}
						<Field.FieldError>{fieldErrors["surname"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field data-invalid={fieldErrors["extensionName"] !== undefined}>
					<Field.FieldLabel for="correction-extension">Extension name (optional)</Field.FieldLabel>
					<Input
						id="correction-extension"
						name="extensionName"
						bind:value={extensionName}
						aria-invalid={fieldErrors["extensionName"] !== undefined}
					/>
					{#if fieldErrors["extensionName"]}
						<Field.FieldError>{fieldErrors["extensionName"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field data-invalid={fieldErrors["studentId"] !== undefined}>
					<Field.FieldLabel for="correction-student-id">Student ID</Field.FieldLabel>
					<Input
						id="correction-student-id"
						name="studentId"
						bind:value={studentId}
						inputmode="numeric"
						aria-invalid={fieldErrors["studentId"] !== undefined}
					/>
					{#if fieldErrors["studentId"]}
						<Field.FieldError>{fieldErrors["studentId"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field data-invalid={fieldErrors["birthday"] !== undefined}>
					<Field.FieldLabel for="correction-birthday">Birthday (optional)</Field.FieldLabel>
					<Input
						id="correction-birthday"
						name="birthday"
						type="date"
						bind:value={birthday}
						aria-invalid={fieldErrors["birthday"] !== undefined}
					/>
					{#if fieldErrors["birthday"]}
						<Field.FieldError>{fieldErrors["birthday"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field data-invalid={fieldErrors["gender"] !== undefined}>
					<Field.FieldLabel for="correction-gender">Gender (optional)</Field.FieldLabel>
					<Input
						id="correction-gender"
						name="gender"
						bind:value={gender}
						aria-invalid={fieldErrors["gender"] !== undefined}
					/>
					{#if fieldErrors["gender"]}
						<Field.FieldError>{fieldErrors["gender"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field data-invalid={fieldErrors["email"] !== undefined}>
					<Field.FieldLabel for="correction-email">Account email</Field.FieldLabel>
					<Input
						id="correction-email"
						name="email"
						type="email"
						bind:value={email}
						autocomplete="email"
						aria-invalid={fieldErrors["email"] !== undefined}
					/>
					{#if fieldErrors["email"]}
						<Field.FieldError>{fieldErrors["email"]}</Field.FieldError>
					{/if}
				</Field.Field>
			</Field.FieldGroup>
		</Field.FieldSet>

		<Field.Field data-invalid={fieldErrors["reason"] !== undefined}>
			<Field.FieldLabel for="correction-reason">Reason for the correction</Field.FieldLabel>
			<Textarea
				id="correction-reason"
				name="reason"
				rows={3}
				bind:value={reason}
				placeholder="Explain what is wrong and what the correct value should be."
				aria-invalid={fieldErrors["reason"] !== undefined}
			/>
			<Field.FieldDescription>
				Use at least 10 characters. The reason is shown to Admin with the changed fields.
			</Field.FieldDescription>
			{#if fieldErrors["reason"]}
				<Field.FieldError>{fieldErrors["reason"]}</Field.FieldError>
			{/if}
		</Field.Field>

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
