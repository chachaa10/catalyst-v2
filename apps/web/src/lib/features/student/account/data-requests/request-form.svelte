<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import SendIcon from "@hugeicons/core-free-icons/SendIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { settle } from "#lib/settle.ts";

	import { dataRequestTypeOptions } from "./helpers.ts";
	import type { DataRequestActionData } from "./types.ts";

	interface Props {
		form: DataRequestActionData | undefined;
	}

	let { form }: Props = $props();

	let busy = $state(false);
	let type = $state("");
	let details = $state("");

	const active = $derived(form?.intent === "submit" ? form : undefined);
	const error = $derived(active?.error);
	const fieldErrors = $derived(active?.fieldErrors ?? {});
</script>

<form
	novalidate
	method="POST"
	action="?/submit"
	class="flex flex-col gap-5"
	use:enhance={() => {
		busy = true;
		return async ({ formElement, result, update }) => {
			const outcome = await settle(() => update({ reset: false }));
			busy = false;
			if (!outcome.ok) {
				throw outcome.error;
			}
			if (result.type === "success") {
				type = "";
				details = "";
				formElement.reset();
			}
		};
	}}
>
	{#if error}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>Data request not submitted</Alert.Title>
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}

	<Field.FieldGroup class="gap-4">
		<Field.Field data-invalid={fieldErrors["type"] !== undefined}>
			<Field.FieldLabel for="data-request-type">Request type</Field.FieldLabel>
			<Select.Root
				type="single"
				name="type"
				required
				items={[...dataRequestTypeOptions]}
				bind:value={type}
			>
				<Select.Trigger
					id="data-request-type"
					class="min-h-11 w-full"
					aria-invalid={fieldErrors["type"] !== undefined}
				>
					<Select.Value placeholder="Choose a request type" />
				</Select.Trigger>
				<Select.Content>
					<Select.Group>
						{#each dataRequestTypeOptions as option (option.value)}
							<Select.Item value={option.value} label={option.label}>
								{option.label}
							</Select.Item>
						{/each}
					</Select.Group>
				</Select.Content>
			</Select.Root>
			<Field.FieldDescription>
				Choose the privacy right or request that fits your situation.
			</Field.FieldDescription>
			{#if fieldErrors["type"]}
				<Field.FieldError>{fieldErrors["type"]}</Field.FieldError>
			{/if}
		</Field.Field>

		<Field.Field data-invalid={fieldErrors["details"] !== undefined}>
			<Field.FieldLabel for="data-request-details">Request details</Field.FieldLabel>
			<Textarea
				id="data-request-details"
				name="details"
				rows={5}
				required
				minlength={10}
				maxlength={2000}
				bind:value={details}
				placeholder="Describe what data or change you are requesting."
				aria-invalid={fieldErrors["details"] !== undefined}
			/>
			<Field.FieldDescription>
				Use 10 to 2000 characters. Do not include passwords or other secrets.
			</Field.FieldDescription>
			<p class="text-xs text-muted-foreground tabular-nums" aria-live="polite">
				{details.length} / 2000 characters
			</p>
			{#if fieldErrors["details"]}
				<Field.FieldError>{fieldErrors["details"]}</Field.FieldError>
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
				<Spinner data-icon="inline-start" aria-label="Submitting data request" />
				Submitting request…
			{:else}
				<HugeiconsIcon icon={SendIcon} data-icon="inline-start" aria-hidden="true" />
				Submit data request
			{/if}
		</Button>
	</div>
</form>
