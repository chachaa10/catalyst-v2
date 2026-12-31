<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import SendIcon from "@hugeicons/core-free-icons/SendIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type {
		ConcernUrgentContact,
		RequestCompanyOption,
	} from "@catalyst-v2/core/requests";

	import FormField from "#lib/components/shared/form-field.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Checkbox from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { settle } from "#lib/settle.ts";

	import { booleanOption, textOption } from "./helpers.ts";
	import type { RequestActionData } from "./types.ts";

	interface Props {
		companies: readonly RequestCompanyOption[];
		form: RequestActionData | undefined;
		urgentContacts: readonly ConcernUrgentContact[];
	}

	let { companies, form, urgentContacts }: Props = $props();

	const active = $derived(form?.intent === "concern" ? form : undefined);
	const error = $derived(active?.error);
	const fieldErrors = $derived(active?.fieldErrors ?? {});

	const values = $derived<Record<string, string | boolean>>(
		active?.values ?? {}
	);

	const companyItems = $derived(
		companies.map((company) => ({ label: company.name, value: company.id }))
	);

	let companyId = $state(
		untrack(() => textOption(values["companyId"], companies[0]?.id ?? ""))
	);

	let subject = $state(untrack(() => textOption(values["subject"], "")));
	let details = $state(untrack(() => textOption(values["details"], "")));
	let acknowledgment = $state(untrack(() => booleanOption(values["acknowledgment"], false)));
	let busy = $state(false);

	const id = $props.id();
</script>

<form
	novalidate
	method="POST"
	action="?type=concern&/createConcern"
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
			<Alert.Title>Concern not submitted</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}

	<Alert.Root class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink">
		<HugeiconsIcon icon={TriangleAlertIcon} aria-hidden="true" />
		<Alert.Title>If you are in immediate danger</Alert.Title>
		<Alert.Description class="text-foreground/80">
			<p>
				This form may not be read immediately. Move to a safe place and contact local
				emergency services or a trusted adult now.
			</p>
			{#if urgentContacts.length > 0}
				<ul class="mt-2 flex list-disc flex-col gap-1 ps-4">
					{#each urgentContacts as contact (contact.label + ":" + contact.contact)}
						<li>
							<span class="font-medium">{contact.label}:</span>
							{contact.contact}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-1">
					No school urgent contact is listed here. Contact your adviser, the OJT office or
					local emergency services.
				</p>
			{/if}
		</Alert.Description>
	</Alert.Root>

	<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
		<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		<Alert.Title>Who can see this concern</Alert.Title>
		<Alert.Description class="text-foreground/80">
			<p>
				Only you and authorized school case staff can read this concern and its updates.
				Your employer and other students cannot access it.
			</p>
			<p>
				This report is not anonymous. Confidentiality is not absolute where school policy
				or the law requires action. Internal case notes are not shown to you.
			</p>
		</Alert.Description>
	</Alert.Root>

	<div class="flex flex-col gap-4">
		<FormField
			error={fieldErrors["companyId"]}
			hint="Concerns are limited to a company where you have a placement record."
			id={`${id}-company`}
			label="Company"
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Select.Root
					type="single"
					name="companyId"
					required
					items={companyItems}
					bind:value={companyId}
				>
					<Select.Trigger
						id={fieldId}
						class="min-h-11 w-full"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					>
						<Select.Value placeholder="Choose your placement company" />
					</Select.Trigger>
					<Select.Content>
						<Select.Group>
							{#each companyItems as company (company.value)}
								<Select.Item value={company.value} label={company.label}>
									{company.label}
								</Select.Item>
							{/each}
						</Select.Group>
					</Select.Content>
				</Select.Root>
			{/snippet}
		</FormField>

		<FormField
			error={fieldErrors["subject"]}
			hint="Use 5 to 200 characters. Do not include passwords or other secrets."
			id={`${id}-subject`}
			label="Subject"
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="subject"
					maxlength={200}
					bind:value={subject}
					placeholder="Summarize the concern in a few words."
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
					class="min-h-11"
				/>
			{/snippet}
		</FormField>

		<FormField
			error={fieldErrors["details"]}
			hint="Use 20 to 4000 characters. Include dates, times and places that help the school understand the concern."
			id={`${id}-details`}
			label="Details"
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Textarea
					id={fieldId}
					name="details"
					rows={6}
					maxlength={4000}
					bind:value={details}
					placeholder="Describe what happened, when and where, and anyone involved."
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
				/>
				<p class="text-xs text-muted-foreground tabular-nums" aria-live="polite">
					{details.length} / 4000 characters
				</p>
			{/snippet}
		</FormField>

		<Field.Field data-invalid={fieldErrors["acknowledgment"] !== undefined}>
			<div class="flex items-start gap-3">
				<Checkbox.Root
					id={`${id}-acknowledgment`}
					name="acknowledgment"
					bind:checked={acknowledgment}
					aria-invalid={fieldErrors["acknowledgment"] !== undefined}
					class="mt-0.5"
				/>
				<label for={`${id}-acknowledgment`} class="text-sm leading-5">
					I understand who can see this concern and that it is not anonymous.
				</label>
			</div>
			{#if fieldErrors["acknowledgment"]}
				<Field.FieldError>{fieldErrors["acknowledgment"]}</Field.FieldError>
			{/if}
		</Field.Field>
	</div>

	<div class="border-t border-border pt-4">
		<Button
			type="submit"
			class="min-h-11 w-full sm:w-auto"
			disabled={busy}
			aria-busy={busy}
		>
			{#if busy}
				<Spinner data-icon="inline-start" aria-label="Submitting concern" />
				Submitting concern…
			{:else}
				<HugeiconsIcon icon={SendIcon} data-icon="inline-start" aria-hidden="true" />
				Submit concern
			{/if}
		</Button>
	</div>
</form>
