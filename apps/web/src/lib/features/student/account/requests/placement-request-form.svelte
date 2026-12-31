<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import SendIcon from "@hugeicons/core-free-icons/SendIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { PlacementRequestContext } from "@catalyst-v2/core/requests";

	import FormField from "#lib/components/shared/form-field.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Checkbox from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { formatStudentMinutes } from "#lib/features/student/format.ts";
	import { settle } from "#lib/settle.ts";

	import {
		booleanOption,
		placementPlacementStatusLabel,
		placementReasonOptions,
		placementTypeOptions,
		replacementReadinessOptions,
		textOption,
	} from "./helpers.ts";
	import type { RequestActionData } from "./types.ts";

	interface Props {
		form: RequestActionData | undefined;
		placement: PlacementRequestContext;
	}

	let { form, placement }: Props = $props();

	const active = $derived(form?.intent === "placement" ? form : undefined);
	const error = $derived(active?.error);
	const fieldErrors = $derived(active?.fieldErrors ?? {});

	const values = $derived<Record<string, string | boolean>>(
		active?.values ?? {}
	);

	const eligibleOptions = $derived(
		placementTypeOptions.filter((option) =>
			placement.eligibleTypes.some((type) => type === option.value)
		)
	);

	let requestType = $state(
		untrack(() => textOption(values["requestType"], placement.eligibleTypes[0] ?? ""))
	);

	let category = $state(untrack(() => textOption(values["category"], "")));
	let reason = $state(untrack(() => textOption(values["reason"], "")));
	let effectiveDate = $state(untrack(() => textOption(values["effectiveDate"], "")));

	let replacementReadiness = $state(
		untrack(() => textOption(values["replacementReadiness"], ""))
	);

	let acknowledgment = $state(untrack(() => booleanOption(values["acknowledgment"], false)));
	let busy = $state(false);

	const id = $props.id();
	const isTransfer = $derived(requestType === "transfer");

	const acknowledgmentText = $derived.by(() => {
		if (requestType === "transfer") {
			return "I understand a transfer request does not change my placement until my adviser approves it. I remain in my current placement and must keep following its rules while the request is reviewed.";
		}

		if (requestType === "termination") {
			return "I understand a termination request does not end my placement until my adviser approves it. I must keep attending and submitting work while the request is reviewed, unless my adviser directs otherwise for safety.";
		}

		if (requestType === "cancellation") {
			return "I understand a cancellation request does not cancel my placement until my adviser approves it. The placement and its requirements stay in place until a decision is recorded.";
		}

		return "I understand a detail correction does not change my placement until my adviser approves it.";
	});
</script>

<form
	novalidate
	method="POST"
	action="?type=placement&/createPlacement"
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
			<Alert.Title>Placement request not submitted</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}

	<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
		<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		<Alert.Title>
			{placement.companyName} · {placement.positionTitle}
		</Alert.Title>
		<Alert.Description class="text-foreground/80">
			<p>
				Current placement status:
				{placementPlacementStatusLabel(placement.status)}.
			</p>
			<p>
				Approved hours:
				<span class="font-medium tabular-nums">
					{formatStudentMinutes(placement.approvedMinutes)}
				</span>. Required hours:
				<span class="font-medium tabular-nums">
					{formatStudentMinutes(placement.requiredMinutes)}
				</span>.
			</p>
			<p>{placement.note}</p>
		</Alert.Description>
	</Alert.Root>

	<Field.FieldGroup class="gap-4">
		<FormField
			error={fieldErrors["requestType"]}
			hint="Only the request types that apply to your current placement status are listed."
			id={`${id}-type`}
			label="Request type"
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Select.Root
					type="single"
					name="requestType"
					required
					items={[...eligibleOptions]}
					bind:value={requestType}
				>
					<Select.Trigger
						id={fieldId}
						class="min-h-11 w-full"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					>
						<Select.Value placeholder="Choose a request type" />
					</Select.Trigger>
					<Select.Content>
						<Select.Group>
							{#each eligibleOptions as option (option.value)}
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
			error={fieldErrors["category"]}
			id={`${id}-category`}
			label="Reason category"
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Select.Root
					type="single"
					name="category"
					required
					items={[...placementReasonOptions]}
					bind:value={category}
				>
					<Select.Trigger
						id={fieldId}
						class="min-h-11 w-full"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					>
						<Select.Value placeholder="Choose a reason category" />
					</Select.Trigger>
					<Select.Content>
						<Select.Group>
							{#each placementReasonOptions as option (option.value)}
								<Select.Item value={option.value} label={option.label}>
									{option.label}
								</Select.Item>
							{/each}
						</Select.Group>
					</Select.Content>
				</Select.Root>
			{/snippet}
		</FormField>

		{#if isTransfer}
			<FormField
				error={fieldErrors["replacementReadiness"]}
				hint="Your adviser reviews a transfer request even before a replacement company is secured."
				id={`${id}-readiness`}
				label="Replacement readiness"
			>
				{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
					<Select.Root
						type="single"
						name="replacementReadiness"
						required={isTransfer}
						items={[...replacementReadinessOptions]}
						bind:value={replacementReadiness}
					>
						<Select.Trigger
							id={fieldId}
							class="min-h-11 w-full"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value placeholder="Choose your replacement readiness" />
						</Select.Trigger>
						<Select.Content>
							<Select.Group>
								{#each replacementReadinessOptions as option (option.value)}
									<Select.Item value={option.value} label={option.label}>
										{option.label}
									</Select.Item>
								{/each}
							</Select.Group>
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>
		{/if}

		<FormField
			error={fieldErrors["effectiveDate"]}
			hint="Leave blank if no date is agreed yet. Your adviser records the final decision."
			id={`${id}-date`}
			label="Requested effective date"
			optional
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Input
					id={fieldId}
					name="effectiveDate"
					type="date"
					bind:value={effectiveDate}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
					class="min-h-11"
				/>
			{/snippet}
		</FormField>

		<FormField
			error={fieldErrors["reason"]}
			hint="Use 15 to 1000 characters. The explanation is shared with your adviser. You can attach evidence in the request conversation after you submit."
			id={`${id}-reason`}
			label="Explanation"
		>
			{#snippet children({ ariaInvalid, describedBy, id: fieldId })}
				<Textarea
					id={fieldId}
					name="reason"
					rows={4}
					maxlength={1000}
					bind:value={reason}
					placeholder="Explain what changed and what you request."
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
				/>
				<p class="text-xs text-muted-foreground tabular-nums" aria-live="polite">
					{reason.length} / 1000 characters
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
					{acknowledgmentText}
				</label>
			</div>
			{#if fieldErrors["acknowledgment"]}
				<Field.FieldError>{fieldErrors["acknowledgment"]}</Field.FieldError>
			{/if}
		</Field.Field>
	</Field.FieldGroup>

	<div class="border-t border-border pt-4">
		<Button
			type="submit"
			class="min-h-11 w-full sm:w-auto"
			disabled={busy}
			aria-busy={busy}
		>
			{#if busy}
				<Spinner data-icon="inline-start" aria-label="Submitting placement request" />
				Submitting request…
			{:else}
				<HugeiconsIcon icon={SendIcon} data-icon="inline-start" aria-hidden="true" />
				Submit placement request
			{/if}
		</Button>
	</div>
</form>
